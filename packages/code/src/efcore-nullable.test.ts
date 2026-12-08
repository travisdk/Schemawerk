// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceFile } from '@schemawerk/core';
import { documentToModel } from '@schemawerk/diagram-er';
import { describe, expect, it } from 'vitest';
import { createCodeImportService } from './service';
import { nodeWasm } from './test-utils';

const importer = createCodeImportService(nodeWasm);

const ENTITY = (header = '') => `${header}
public class Person { public int Id {get;set;} public string Name {get;set;} public string? Nick {get;set;} }
public class Db : DbContext { public DbSet<Person> People { get; set; } }`;

const PROJECT = (nullable: string) =>
  `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>${nullable}</PropertyGroup></Project>`;

async function nullableOf(files: SourceFile[]) {
  const { document, warnings } = await importer.import(files, {
    languages: ['csharp'],
    includePrivate: false,
    target: 'er',
  });
  const people = documentToModel(document).entities.find((e) => e.name === 'People');
  return { name: people?.attributes.find((a) => a.name === 'Name')?.nullable, warnings };
}

const guessed = (w: readonly string[]) => w.some((x) => x.includes('guessed from the code'));

describe('kodeimport: nullable reference types', () => {
  it('projektfilens Nullable afgør det, også mod hvad koden ellers tyder på', async () => {
    const on = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY() },
      { path: 'A/A.csproj', text: PROJECT('<Nullable>enable</Nullable>') },
    ]);
    expect(on).toEqual({ name: false, warnings: [] });
    // `string?` står i koden, men projektet har nullable slået fra: `string` er valgfri.
    const off = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY() },
      { path: 'A/A.csproj', text: PROJECT('') },
    ]);
    expect(off).toEqual({ name: true, warnings: [] });
  });

  it('Directory.Build.props i en overliggende mappe bruges', async () => {
    const r = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY() },
      { path: 'A/A.csproj', text: PROJECT('') },
      {
        path: 'Directory.Build.props',
        text: '<Project><PropertyGroup><Nullable>enable</Nullable></PropertyGroup></Project>',
      },
    ]);
    expect(r).toEqual({ name: false, warnings: [] });
  });

  it('#nullable i filen vinder over projektet, og restore går tilbage til projektet', async () => {
    const project = { path: 'A/A.csproj', text: PROJECT('<Nullable>disable</Nullable>') };
    const enabled = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY('#nullable enable') },
      project,
    ]);
    expect(enabled.name).toBe(false);
    const restored = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY('#nullable enable\n#nullable restore') },
      project,
    ]);
    expect(restored.name).toBe(true);
    const annotationsOnly = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY('#nullable enable annotations') },
      project,
    ]);
    expect(annotationsOnly.name).toBe(false);
    const warningsOnly = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY('#nullable enable warnings') },
      project,
    ]);
    expect(warningsOnly.name).toBe(true);
    const disabled = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY('#nullable disable') },
      { path: 'A/A.csproj', text: PROJECT('<Nullable>enable</Nullable>') },
    ]);
    expect(disabled.name).toBe(true);
  });

  it('direktivet gælder fra sin linje: typer før det følger projektet', async () => {
    const text = `public class Early { public int Id {get;set;} public string Name {get;set;} }
#nullable enable
public class Late { public int Id {get;set;} public string Name {get;set;} }
public class Db : DbContext { public DbSet<Early> Earlies { get; set; } public DbSet<Late> Lates { get; set; } }`;
    const { document } = await importer.import(
      [
        { path: 'A/Db.cs', text },
        { path: 'A/A.csproj', text: PROJECT('') },
      ],
      { languages: ['csharp'], includePrivate: false, target: 'er' },
    );
    const m = documentToModel(document);
    const nameOf = (table: string) =>
      m.entities.find((e) => e.name === table)?.attributes.find((a) => a.name === 'Name')?.nullable;
    expect(nameOf('Earlies')).toBe(true);
    expect(nameOf('Lates')).toBe(false);
  });

  it('uden projektfil gættes der ud fra koden, med en besked om det', async () => {
    const r = await nullableOf([{ path: 'A/Db.cs', text: ENTITY() }]);
    expect(r.name).toBe(false);
    expect(guessed(r.warnings)).toBe(true);
    const noHints = await nullableOf([
      {
        path: 'A/Db.cs',
        text: `public class Person { public int Id {get;set;} public string Name {get;set;} }
public class Db : DbContext { public DbSet<Person> People { get; set; } }`,
      },
    ]);
    expect(noHints.name).toBe(true);
    expect(guessed(noHints.warnings)).toBe(true);
  });

  it('en projektfil uden nullable i en mappe giver ikke beskeden', async () => {
    const r = await nullableOf([
      { path: 'A/Db.cs', text: ENTITY() },
      { path: 'A/A.csproj', text: PROJECT('') },
    ]);
    expect(guessed(r.warnings)).toBe(false);
  });

  it('projektfiler tæller ikke som kildefiler', async () => {
    const files = [
      { path: 'A/Db.cs', text: ENTITY() },
      { path: 'A/A.csproj', text: PROJECT('') },
    ];
    expect((await importer.analyze(files)).files).toEqual({ csharp: 1, typescript: 0 });
    expect(importer.projectExtensions).toEqual(['csproj', 'props', 'targets']);
  });
});
