// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allTools, callToolAsync } from '../mcp/server';
import { captureIo, tempDirFactory } from '../testing/helpers';
import { run } from './run';

const tempDir = tempDirFactory();
const ids = join(
  fileURLToPath(new URL('../../../../packages/code-sync/fixtures/', import.meta.url)),
  'csharp-ids',
);

interface Saved {
  nodes: { text: string; data: { attributes?: string[] } }[];
  edges: { type: string; data: { label?: string } }[];
}
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Saved;
const attributesOf = (doc: Saved, name: string) =>
  doc.nodes.find((n) => n.text === name)?.data.attributes?.join(' ') ?? '';

async function cli(args: string[]) {
  const io = captureIo('');
  const code = await run(args, io);
  return { code, err: io.stderr() };
}

describe('kommandolinjen: id-referencer og fremmednøgler', () => {
  it('skjuler fremmednøglen som standard og har kun én streg', async () => {
    const out = join(tempDir(), 'a.swerk');
    expect((await cli(['import', 'csharp', ids, '--out', out])).code).toBe(0);
    const doc = read(out);
    expect(doc.edges).toHaveLength(1);
    expect(attributesOf(doc, 'Order')).not.toContain('CustomerId');
  });

  it('--show-foreign-keys beholder fremmednøglen', async () => {
    const out = join(tempDir(), 'b.swerk');
    await cli(['import', 'csharp', ids, '--out', out, '--show-foreign-keys']);
    expect(attributesOf(read(out), 'Order')).toContain('CustomerId');
  });

  it('--id-references afvises med en ukendt værdi', async () => {
    const out = join(tempDir(), 'c.swerk');
    const result = await cli(['import', 'csharp', ids, '--out', out, '--id-references', 'x']);
    expect(result.code).not.toBe(0);
    expect(result.err).toContain('--id-references must be');
  });

  it('MCP import_code har de samme to valg', async () => {
    const tool = allTools.find((t) => t.name === 'import_code');
    if (!tool) throw new Error('mangler import_code');
    const path = join(tempDir(), 'd.swerk');
    const result = await callToolAsync(tool, {
      source: ids,
      path,
      hideForeignKeys: false,
      idReferences: 'by-id',
    });
    expect(result.isError, result.text).toBe(false);
    expect(attributesOf(read(path), 'Order')).toContain('CustomerId');
  });
});
