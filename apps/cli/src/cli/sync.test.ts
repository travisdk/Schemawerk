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

  it('takes the same choices as import, saves them and uses them next time', async () => {
    const dir = tempDir();
    const code = join(dir, 'App');
    mkdirSync(code);
    const source = join(code, 'Shop.cs');
    const out = join(dir, 'a.swerk');
    writeFileSync(
      source,
      `namespace Shop.Domain;
public class Customer { public int Id {get;set;} private int secret; }
public record CustomerRegisteredEvent(int Id);`,
    );
    await cli(['import', 'csharp', code, '--out', out]);
    expect(readFileSync(out, 'utf8')).not.toContain('CustomerRegisteredEvent');

    const result = await cli(['sync', out, code, '--role', 'domain-event']);
    expect(result.code, result.err).toBe(0);
    expect(result.out).toContain('Because of the new choices:');
    expect(result.out).toContain('added class CustomerRegisteredEvent');
    const again = await cli(['sync', out, code, '--check']);
    expect(again.code).toBe(0);
    expect(again.out).not.toContain('CustomerRegisteredEvent');

    const without = await cli(['sync', out, code, '--private']);
    expect(without.out).toContain('removed class CustomerRegisteredEvent');
    expect(without.out).toContain('added member Customer.secret');
  });

  it('refuses class options for an ER diagram', async () => {
    const dir = tempDir();
    const code = join(dir, 'App');
    mkdirSync(code);
    writeFileSync(join(code, 'Db.cs'), context(''));
    const out = join(dir, 'a.swerk');
    await cli(['import', 'csharp', code, '--diagram', 'er', '--out', out]);
    const result = await cli(['sync', out, code, '--focus', 'all']);
    expect(result.code).toBe(1);
    expect(result.err).toContain('only applies to class diagrams');
  });

  it('uses the data model by default with EF Core, and keeps a diagram focus when not given', async () => {
    const dir = tempDir();
    const code = join(dir, 'App');
    mkdirSync(code);
    writeFileSync(
      join(code, 'Db.cs'),
      `namespace Shop.Domain;
public interface IBuyer {}
public class Customer : IBuyer { public int Id {get;set;} }
public record CustomerRegisteredEvent(int Id);
public class Db : DbContext { public DbSet<Customer> Customers {get;set;} }`,
    );
    const data = join(dir, 'data.swerk');
    await cli(['import', 'csharp', code, '--out', data]);
    expect(readFileSync(data, 'utf8')).not.toContain('IBuyer');

    const domain = join(dir, 'domain.swerk');
    await cli(['import', 'csharp', code, '--out', domain, '--focus', 'domain']);
    expect(readFileSync(domain, 'utf8')).toContain('IBuyer');
    const result = await cli(['sync', domain, code, '--role', 'domain-event']);
    expect(result.code, result.err).toBe(0);
    expect(result.out).not.toContain('removed');
    expect(readFileSync(domain, 'utf8')).toContain('IBuyer');
  });
});
