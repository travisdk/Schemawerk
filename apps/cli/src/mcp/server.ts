// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { VERSION } from '../version';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { documentTools } from './tools-document';
import { editTools } from './tools-edit';
import { imageTools } from './tools-image';
import { decorTools } from './tools-decor';
import { freeformTools } from './tools-freeform';
import { codeTools } from './tools-code';
import { asText, errorText, type Tool } from './tool';
import { serveStdio } from './stdio-session';

export const allTools: readonly Tool[] = [
  ...documentTools,
  ...editTools,
  ...imageTools,
  ...decorTools,
  ...freeformTools,
  ...codeTools,
] as readonly Tool[];

/** Kører et værktøj og pakker svaret; fejl bliver til isError med en forklarende tekst. */
export function callTool(tool: Tool, args: unknown): { text: string; isError: boolean } {
  try {
    return { text: asText(tool.run(args as never)), isError: false };
  } catch (error) {
    return { text: errorText(error), isError: true };
  }
}

/** Som `callTool`, men venter på værktøjer der arbejder asynkront (PDF). Serveren bruger denne. */
export async function callToolAsync(tool: Tool, args: unknown) {
  try {
    return { text: asText(await tool.run(args as never)), isError: false };
  } catch (error) {
    return { text: errorText(error), isError: true };
  }
}

export function createMcpServer(version = VERSION): McpServer {
  const server = new McpServer({ name: 'schemawerk', version });
  for (const tool of allTools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.schema,
        annotations: { readOnlyHint: tool.readOnly, destructiveHint: false },
      },
      async (args: unknown) => {
        const { text, isError } = await callToolAsync(tool, args);
        return { content: [{ type: 'text' as const, text }], ...(isError ? { isError } : {}) };
      },
    );
  }
  return server;
}

/** Starter serveren på stdio og vender først tilbage, når forbindelsen er lukket. */
export async function runMcpServer(): Promise<void> {
  await serveStdio(createMcpServer());
}
