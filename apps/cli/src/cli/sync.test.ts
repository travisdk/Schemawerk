// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { captureIo, tempDirFactory } from '../testing/helpers';
import { run } from './run';

const tempDir = tempDirFactory();

async function cli(args: string[]) {
  const io = captureIo('');
  const code = await run(args, io);
  return { code, out: io.stdout(), err: io.stderr() };
}

const context = (extra: string) =>
  `public class Customer { public int Id {get;set;} public int Age {get;set;} ${extra} }
public class Db : DbContext { public DbSet<Customer> Customers { get; set; } }`;

describe('sync', () => {
  it('--check says the diagram is behind, and sync brings it up to date', async () => {
    const dir = tempDir();
    const code = join(dir, 'App');
    mkdirSync(code);
    const source = join(code, 'Db.cs');
    const out = join(dir, 'a.swerk');
    writeFileSync(source, context(''));
    expect((await cli(['import', 'csharp', code, '--diagram', 'er', '--out', out])).code).toBe(0);
    expect((await cli(['sync', out, code, '--check'])).code).toBe(0);

    writeFileSync(source, context('public int Points {get;set;}'));
    const before = readFileSync(out, 'utf8');
    const check = await cli(['sync', out, code, '--check']);
    expect(check.code, check.err).toBe(1);
    expect(check.out).toContain('added column Customers.Points');
    expect(readFileSync(out, 'utf8')).toBe(before);

    expect((await cli(['sync', out, code])).code).toBe(0);
    expect(readFileSync(out, 'utf8')).toContain('Points');
    expect((await cli(['sync', out, code, '--check'])).code).toBe(0);
  });

  it('removes nothing while a file has syntax errors', async () => {
    const dir = tempDir();
    const code = join(dir, 'App');
    mkdirSync(code);
    const source = join(code, 'Db.cs');
    const out = join(dir, 'a.swerk');
    writeFileSync(source, context(''));
    await cli(['import', 'csharp', code, '--diagram', 'er', '--out', out]);
    writeFileSync(source, context('').replace('public int Age {get;set;}', 'public int'));
    const result = await cli(['sync', out, code]);
    expect(result.err).toContain('nothing was removed');
    expect(readFileSync(out, 'utf8')).toContain('Age');
  });

  it('keeps a class diagram up to date with the choices from the import', async () => {
    const dir = tempDir();
    const code = join(dir, 'App');
    mkdirSync(code);
    const source = join(code, 'Shop.cs');
    const out = join(dir, 'a.swerk');
    const classes = (extra: string) =>
      `public class Customer { public int Id {get;set;} ${extra} private int secret; }
public class CustomerValidator { public void Check() {} }`;
    writeFileSync(source, classes(''));
    expect((await cli(['import', 'csharp', code, '--private', '--out', out])).code).toBe(0);
    expect((await cli(['sync', out, code, '--check'])).code).toBe(0);

    writeFileSync(source, classes('public string Name {get;set;}'));
    const check = await cli(['sync', out, code, '--check']);
    expect(check.code, check.err).toBe(1);
    expect(check.out).toContain('added member Customer.Name');
    expect(check.out).not.toContain('Validator');
    expect((await cli(['sync', out, code])).code).toBe(0);
    expect(readFileSync(out, 'utf8')).toContain('secret');
  });
});
