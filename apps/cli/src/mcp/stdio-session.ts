// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

/**
 * Serverens levetid på stdio. SDK'ets StdioServerTransport lytter ikke efter at input slutter, så
 * uden dette blev forbindelsen aldrig lukket, og Node afsluttede med exitkode 13. Her lukkes den,
 * når klienten lukker input (eller holder op med at læse), og ved SIGINT, SIGTERM og SIGHUP.
 * Kald der er i gang, besvares færdigt først.
 */
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

type RequestId = string | number;

/** Holder øje med hvilke forespørgsler der endnu ikke er besvaret. */
function trackRequests(transport: StdioServerTransport, onChange: () => void): Set<RequestId> {
  const pending = new Set<RequestId>();
  const receive = transport.onmessage;
  transport.onmessage = (message) => {
    if ('method' in message) {
      if ('id' in message) pending.add(message.id);
      // En annulleret forespørgsel får intet svar.
      else if (message.method === 'notifications/cancelled')
        pending.delete(message.params?.requestId as RequestId);
    }
    receive?.(message);
    onChange();
  };
  const send = transport.send.bind(transport);
  transport.send = async (message) => {
    await send(message);
    if (!('method' in message) && message.id !== undefined) pending.delete(message.id);
    onChange();
  };
  return pending;
}

/** Forbinder serveren til stdin/stdout og vender tilbage, når den er lukket pænt ned. */
export async function serveStdio(server: McpServer): Promise<void> {
  const transport = new StdioServerTransport();
  let closing = false;
  let markClosed: () => void = () => undefined;
  const closed = new Promise<void>((resolve) => (markClosed = resolve));
  server.server.onclose = markClosed;
  await server.connect(transport);
  // connect() har sat transportens modtager; data læses først senere, så intet går tabt.
  const pending = trackRequests(transport, () => closeWhenIdle());
  const closeWhenIdle = () => {
    if (closing && pending.size === 0) void server.close();
  };
  const shutdown = () => {
    closing = true;
    closeWhenIdle();
  };
  process.stdin.once('end', shutdown);
  process.stdin.once('close', shutdown);
  // Klienten kan ikke længere modtage svar: der er intet at vente på.
  process.stdout.once('error', () => void server.close());
  for (const signal of SIGNALS) process.once(signal, shutdown);
  await closed;
  for (const signal of SIGNALS) process.removeListener(signal, shutdown);
  // Ved et signal er input stadig åbent og ville holde processen i live.
  process.stdin.destroy();
}
