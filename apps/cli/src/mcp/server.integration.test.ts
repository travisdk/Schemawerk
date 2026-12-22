// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseDocument } from '@schemawerk/core';
import { tempDirFactory } from '../testing/helpers';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const bundle = join(root, 'dist', 'schemawerk.mjs');
const tempDir = tempDirFactory();

let client: Client;
let dir: string;

beforeAll(async () => {
  execFileSync('node', ['build.mjs'], { cwd: root });
  dir = tempDir();
  client = new Client({ name: 'integration-test', version: '1.0.0' });
  await client.connect(
    new StdioClientTransport({ command: 'node', args: [bundle, 'mcp'], cwd: dir }),
  );
}, 60000);
afterAll(async () => {
  await client?.close();
});

async function call(name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text: string }[];
  const text = content[0]?.text ?? '';
  return { text, isError: result.isError === true, json: () => JSON.parse(text) };
}

function opens(file: string) {
  const parsed = parseDocument(readFileSync(file, 'utf8'));
  expect(parsed.ok).toBe(true);
  return parsed.ok ? parsed.document : null;
}

describe('MCP-serveren som rigtig proces', () => {
  it('den byggede kommandolinje har skrifter og webp-afkoder med', async () => {
    const file = join(dir, 'webp.swerk');
    const picture = join(dir, 'p.webp');
    const out = join(dir, 'webp.pdf');
    // 2 × 2 pixels, tabsfri webp.
    writeFileSync(
      picture,
      Buffer.from('UklGRhwAAABXRUJQVlA4TA8AAAAvAUAAAAcQ/Y/+ByKi/wEA', 'base64'),
    );
    execFileSync('node', [bundle, 'new', 'mindmap', file]);
    const info = JSON.parse(execFileSync('node', [bundle, 'info', file, '--json']).toString());
    execFileSync('node', [bundle, 'set-image', file, info.elements[0].id, picture]);
    execFileSync('node', [bundle, 'export', file, '--format', 'pdf', '--out', out]);
    expect(readFileSync(out).toString('latin1')).toContain('/Subtype /Image');
  }, 60000);

  it('eksporterer PDF gennem den byggede server', async () => {
    const file = join(dir, 'pdf.swerk');
    const out = join(dir, 'pdf.pdf');
    await call('create_document', { path: file, type: 'mindmap' });
    const result = await call('export_pdf', { path: file, out });
    expect(result.isError).toBe(false);
    expect(result.json()).toMatchObject({ pages: 1 });
    expect(readFileSync(out).subarray(0, 5).toString()).toBe('%PDF-');
  }, 30000);

  it('annoncerer alle værktøjer', async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const name of [
      'list_diagram_types',
      'create_document',
      'read_document',
      'add_elements',
      'update_elements',
      'remove_elements',
      'add_relations',
      'update_relations',
      'remove_relations',
      'arrange',
      'validate',
      'import_text',
      'export_text',
      'export_svg',
      'export_pdf',
    ])
      expect(names).toContain(name);
    expect(tools.find((t) => t.name === 'read_document')?.annotations?.readOnlyHint).toBe(true);
  });

  it('opretter et klassediagram, som kan åbnes og valideres', async () => {
    const file = join(dir, 'classes.swerk');
    expect(
      (await call('create_document', { path: file, type: 'uml-class', title: 'Zoo' })).isError,
    ).toBe(false);
    const added = await call('add_elements', {
      path: file,
      elements: [
        { kind: 'class', text: 'Animal\n--\n+ name: string\n--\n+ speak(): void' },
        { kind: 'class', text: 'Dog' },
      ],
    });
    expect(added.isError, added.text).toBe(false);
    const rel = await call('add_relations', {
      path: file,
      relations: [{ source: 'Dog', target: 'Animal', kind: 'uml.generalization' }],
    });
    expect(rel.isError, rel.text).toBe(false);
    expect((await call('arrange', { path: file })).isError).toBe(false);
    expect((await call('validate', { path: file })).json().valid).toBe(true);
    const doc = opens(file);
    expect(doc?.diagramType).toBe('uml-class');
    expect(doc?.nodes).toHaveLength(2);
    expect(doc?.edges).toHaveLength(1);
    expect((await call('export_text', { path: file, format: 'mermaid' })).text).toMatch(
      /Dog --\|> Animal|Animal <\|-- Dog/,
    );
  });

  it('opretter et ER-diagram, som kan åbnes og valideres', async () => {
    const file = join(dir, 'shop.swerk');
    await call('create_document', { path: file, type: 'er', title: 'Shop' });
    const added = await call('add_elements', {
      path: file,
      elements: [
        { text: 'customers\nid: int PK\nname: varchar(100) NN' },
        { text: 'orders\nid: int PK\ncustomer_id: int FK NN' },
      ],
    });
    expect(added.isError, added.text).toBe(false);
    expect(
      (
        await call('add_relations', {
          path: file,
          relations: [{ source: 'orders', target: 'customers' }],
        })
      ).isError,
    ).toBe(false);
    expect((await call('validate', { path: file })).json().valid).toBe(true);
    expect(opens(file)?.edges).toHaveLength(1);
    expect((await call('export_text', { path: file, format: 'sql-sqlite' })).text).toContain(
      'CREATE TABLE',
    );
  });

  it('returnerer fejl som tekst uden at lukke forbindelsen', async () => {
    const bad = await call('add_elements', {
      path: join(dir, 'missing.swerk'),
      elements: [{ text: 'x' }],
    });
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain('not found');
    expect((await call('list_diagram_types', {})).isError).toBe(false);
  });

  it('afviser ugyldige argumenter med en skemafejl', async () => {
    const result = await client.callTool({
      name: 'add_elements',
      arguments: { path: join(dir, 'x.swerk') },
    });
    expect(result.isError).toBe(true);
  });

  it('den byggede kommando læser C# med de medfølgende grammatikker', () => {
    const file = join(dir, 'fromcode.swerk');
    const source = join(root, '..', '..', 'packages', 'code-sync', 'fixtures', 'efcore');
    execFileSync('node', [bundle, 'import', 'csharp', source, '--out', file, '--diagram', 'er']);
    expect(opens(file)?.diagramType).toBe('er');
    expect(existsSync(join(root, 'dist', 'wasm', 'tree-sitter-c_sharp.wasm'))).toBe(true);
  });

  it('dist findes efter bygning', () => {
    expect(existsSync(bundle)).toBe(true);
  });
});

/** Serveren som en rå proces, så exitkode og stderr kan ses. */
function startServer() {
  const child = spawn('node', [bundle, 'mcp'], { cwd: dir });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.on('close', (code, signal) => resolve({ code, signal }));
  });
  const answers = () =>
    stdout
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { id: number });
  return { child, exited, answers, stderr: () => stderr };
}

function send(child: ChildProcessWithoutNullStreams, id: number, method: string, params: object) {
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
}

const initialize = {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'raw', version: '1' },
};

describe('MCP-serverens nedlukning', () => {
  it('afslutter med 0 og uden advarsler, når input lukkes uden en eneste besked', async () => {
    const server = startServer();
    server.child.stdin.end();
    expect(await server.exited).toEqual({ code: 0, signal: null });
    expect(server.stderr()).toBe('');
  }, 20000);

  it('besvarer igangværende kald, før den lukker, når input lukkes', async () => {
    const file = join(dir, 'luk.swerk');
    const out = join(dir, 'luk.pdf');
    execFileSync('node', [bundle, 'new', 'mindmap', file]);
    const server = startServer();
    send(server.child, 1, 'initialize', initialize);
    send(server.child, 2, 'tools/call', { name: 'export_pdf', arguments: { path: file, out } });
    server.child.stdin.end();
    expect(await server.exited).toEqual({ code: 0, signal: null });
    expect(server.answers().map((a) => a.id)).toEqual([1, 2]);
    expect(existsSync(out)).toBe(true);
    expect(server.stderr()).toBe('');
  }, 20000);

  // Windows har ikke POSIX-signaler: kill() afslutter processen straks, uden at den kan reagere.
  it.skipIf(process.platform === 'win32').each(['SIGINT', 'SIGTERM', 'SIGHUP'] as const)(
    'afslutter med 0 og uden advarsler ved %s, mens input stadig er åbent',
    async (signal) => {
      const server = startServer();
      send(server.child, 1, 'initialize', initialize);
      // Svaret viser, at serveren er klar og lytter på signaler.
      await new Promise((resolve) => server.child.stdout.once('data', resolve));
      server.child.kill(signal);
      expect(await server.exited).toEqual({ code: 0, signal: null });
      expect(server.stderr()).toBe('');
    },
    20000,
  );
});
