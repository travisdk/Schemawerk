// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allTools, callToolAsync } from '../mcp/server';
import { captureIo, tempDirFactory } from '../testing/helpers';
import { run } from './run';

const tempDir = tempDirFactory();
const fixtures = fileURLToPath(
  new URL('../../../../packages/code-sync/fixtures/', import.meta.url),
);
const cqrs = join(fixtures, 'focus-cqrs');

async function cli(args: string[]) {
  const io = captureIo('');
  const code = await run(args, io);
  return { code, out: io.stdout(), err: io.stderr() };
}

const namesIn = (file: string) =>
  (JSON.parse(readFileSync(file, 'utf8')) as { nodes: { text: string }[] }).nodes
    .map((n) => n.text)
    .sort();

const importCqrs = async (...flags: string[]) => {
  const out = join(tempDir(), 'a.swerk');
  const result = await cli(['import', 'csharp', cqrs, '--out', out, ...flags]);
  return { ...result, names: result.code === 0 ? namesIn(out) : [] };
};

describe('kommandolinjen: fokus og filtre', () => {
  it('domænemodellen er standard, og det udeladte tælles', async () => {
    const result = await importCqrs();
    expect(result.code, result.err).toBe(0);
    expect(result.names).toContain('Order');
    expect(result.names).not.toContain('PlaceOrderHandler');
    expect(result.err).toMatch(/left out: .*4 handler/);
  });

  it.each([
    [
      ['--focus', 'ef'],
      ['Customer', 'Entity<TId>', 'Money', 'Order', 'OrderLine', 'OrderStatus'],
    ],
    [['--project', 'Shop.Application'], ['IClock']],
    [
      ['--around', 'OrderLine', '--depth', '1'],
      ['Entity<TId>', 'Order', 'OrderLine'],
    ],
    [
      ['--exclude', 'Shop.Domain', '--include', 'Shop.Domain/ValueObjects'],
      ['CustomerId', 'Money'],
    ],
  ])('%s', async (flags, expected) => {
    expect((await importCqrs(...flags)).names).toEqual(expected);
  });

  it('--role tager en udeladt gruppe med, og alt tager alt', async () => {
    expect((await importCqrs('--role', 'dto')).names).toContain('OrderDto');
    expect((await importCqrs('--focus', 'all')).names).toContain('OrderTests');
  });

  it('repositories og domænetjenester udelades, tælles og kan tilvælges', async () => {
    const plain = await importCqrs();
    expect(plain.names).not.toContain('IOrderRepository');
    expect(plain.names).not.toContain('PriceCalculator');
    expect(plain.err).toMatch(/2 repository/);
    expect(plain.err).toMatch(/1 domain-service/);
    const added = await importCqrs('--role', 'repository', '--role', 'domain-service');
    expect(added.names).toEqual(
      expect.arrayContaining(['IOrderRepository', 'OrderStore', 'PriceCalculator']),
    );
  });

  it('ukendte værdier giver en forklaring', async () => {
    expect((await importCqrs('--focus', 'nope')).err).toContain('domain, ef, projects, all');
    expect((await importCqrs('--role', 'nope')).err).toContain('Unknown role');
    expect((await importCqrs('--project', 'Nope')).err).toContain('Shop.Domain');
    expect((await importCqrs('--depth', '2')).err).toContain('around');
  });
});

describe('MCP: import_code', () => {
  const tool = allTools.find((t) => t.name === 'import_code');
  if (!tool) throw new Error('import_code is missing');

  it('importerer domænemodellen og overskriver ikke uden at blive bedt om det', async () => {
    const path = join(tempDir(), 'b.swerk');
    const first = await callToolAsync(tool, { source: cqrs, path });
    expect(first.isError, first.text).toBe(false);
    expect(first.text).toContain('handler');
    expect(namesIn(path)).not.toContain('OrderDto');
    expect((await callToolAsync(tool, { source: cqrs, path })).text).toContain('already exists');
    await callToolAsync(tool, { source: cqrs, path, overwrite: true, roles: ['dto'] });
    expect(namesIn(path)).toContain('OrderDto');
  });

  it('kan tilvælge repositories', async () => {
    const path = join(tempDir(), 'c.swerk');
    const result = await callToolAsync(tool, { source: cqrs, path, roles: ['repository'] });
    expect(result.isError, result.text).toBe(false);
    expect(namesIn(path)).toContain('IOrderRepository');
  });
});
