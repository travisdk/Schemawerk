// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { readSourceFiles } from '../code-import';
import { captureIo, tempDirFactory } from '../testing/helpers';
import { run } from './run';

const tempDir = tempDirFactory();
let dir: string;
beforeEach(() => {
  dir = tempDir();
});

async function cli(args: string[]) {
  const io = captureIo('');
  const code = await run(args, io);
  return { code, out: io.stdout(), err: io.stderr() };
}

const write = (path: string, text: string) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
};

const CONTEXT = `public class Customer { public int Id {get;set;} public string Name {get;set;} = ""; }
public class Db : DbContext { public DbSet<Customer> Customers { get; set; } }`;

const SNAPSHOT = `partial class DbModelSnapshot : ModelSnapshot
{
  protected override void BuildModel(ModelBuilder modelBuilder)
  {
    modelBuilder.Entity("Shop.Customer", b =>
      {
        b.Property<int>("Id").HasColumnType("int");
        b.Property<string>("Name").IsRequired().HasColumnType("nvarchar(max)");
        b.HasKey("Id");
        b.ToTable("Clients");
      });
  }
}`;

const PROPS = '<Project><PropertyGroup><Nullable>enable</Nullable></PropertyGroup></Project>';
const CSPROJ = '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup /></Project>';

describe('kodeimport i kommandolinjen: projektfiler', () => {
  it('en mappe i et projekt tager .csproj og Directory.Build.props fra mapperne ovenfor med', () => {
    write(join(dir, 'Directory.Build.props'), PROPS);
    write(join(dir, 'App', 'App.csproj'), CSPROJ);
    write(join(dir, 'App', 'Domain', 'Db.cs'), CONTEXT);
    const paths = readSourceFiles(join(dir, 'App', 'Domain')).map((f) => f.path);
    expect(paths.sort()).toEqual(['../Directory.Build.props', 'App.csproj', 'Domain/Db.cs']);
  });

  it('projektfiler i den valgte mappe følger med, og en .csproj ovenfor tages kun uden en nedenfor', () => {
    write(join(dir, 'Other.csproj'), CSPROJ);
    write(join(dir, 'App', 'App.csproj'), CSPROJ);
    write(join(dir, 'App', 'Db.cs'), CONTEXT);
    expect(
      readSourceFiles(join(dir, 'App'))
        .map((f) => f.path)
        .sort(),
    ).toEqual(['App/App.csproj', 'App/Db.cs']);
  });

  it('nullable læses fra dem, så der ikke gættes; uden dem gættes der, med en besked', async () => {
    write(join(dir, 'Directory.Build.props'), PROPS);
    write(join(dir, 'App', 'App.csproj'), CSPROJ);
    write(join(dir, 'App', 'Domain', 'Db.cs'), CONTEXT);
    const out = join(dir, 'a.swerk');
    const known = await cli([
      'import',
      'csharp',
      join(dir, 'App', 'Domain'),
      '--out',
      out,
      '--diagram',
      'er',
    ]);
    expect(known.code, known.err).toBe(0);
    expect(known.err).not.toContain('guessed');
    write(join(dir, 'Lone', 'Db.cs'), CONTEXT);
    const lone = await cli([
      'import',
      'csharp',
      join(dir, 'Lone'),
      '--out',
      join(dir, 'b.swerk'),
      '--diagram',
      'er',
    ]);
    expect(lone.err).toContain('guessed from the code');
  });
});

describe('kodeimport i kommandolinjen: ModelSnapshot er forvalgt', () => {
  beforeEach(() => {
    write(join(dir, 'Db.cs'), CONTEXT);
    write(join(dir, 'Migrations', 'DbModelSnapshot.cs'), SNAPSHOT);
    write(join(dir, 'A.csproj'), CSPROJ);
  });

  const tables = async (out: string) => {
    const info = JSON.parse((await cli(['info', out, '--json'])).out) as { elements?: unknown };
    return JSON.stringify(info);
  };

  it('uden --ef-source læses ModelSnapshot, med en forklaring', async () => {
    const out = join(dir, 'a.swerk');
    const r = await cli(['import', 'csharp', dir, '--out', out, '--diagram', 'er']);
    expect(r.code, r.err).toBe(0);
    expect(r.err).toContain('most precise source');
    expect(await tables(out)).toContain('Clients');
  });

  it('--ef-source context vælger DbContext, uden forklaring', async () => {
    const out = join(dir, 'b.swerk');
    const r = await cli([
      'import',
      'csharp',
      dir,
      '--out',
      out,
      '--diagram',
      'er',
      '--ef-source',
      'context',
    ]);
    expect(r.code, r.err).toBe(0);
    expect(r.err).not.toContain('most precise source');
    expect(await tables(out)).toContain('Customers');
  });
});
