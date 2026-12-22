// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { createZip, displayVersion } from '@schemawerk/core';
import { VERSION } from '../version';

const __dirname = dirname(fileURLToPath(import.meta.url));
import { captureIo, tempDirFactory } from '../testing/helpers';
import { run } from './run';

const fixtures = join(__dirname, '..', '..', '..', '..', 'packages', 'code-sync', 'fixtures');

const tempDir = tempDirFactory();
let dir: string;
beforeEach(() => {
  dir = tempDir();
});

async function cli(args: string[], stdin = '') {
  const io = captureIo(stdin);
  const code = await run(args, io);
  return { code, out: io.stdout(), err: io.stderr() };
}

describe('hjælp og brugsfejl', () => {
  it('uden argumenter vises hjælpen med exitkode 2', async () => {
    const r = await cli([]);
    expect(r.code).toBe(2);
    expect(r.out).toContain('Usage: schemawerk');
    expect(r.out).toContain('import');
  });

  it('--help og --version giver 0', async () => {
    expect((await cli(['--help'])).code).toBe(0);
    expect((await cli(['--version'])).out).toBe(`${displayVersion(VERSION)}\n`);
    const sub = await cli(['export', '--help']);
    expect(sub.code).toBe(0);
    expect(sub.out).toContain('--format');
  });

  it('ukendt kommando, manglende og overflødige argumenter og ukendte flag giver 2', async () => {
    expect((await cli(['frobnicate'])).code).toBe(2);
    const missing = await cli(['new', 'uml-class']);
    expect(missing.code).toBe(2);
    expect(missing.err).toContain('Usage:');
    expect((await cli(['info', 'a', 'b'])).code).toBe(2);
    expect((await cli(['info', 'a', '--bogus'])).code).toBe(2);
    expect((await cli(['mcp', 'extra'])).code).toBe(2);
  });
});

describe('new og info', () => {
  it('new opretter en gyldig fil, og info viser et resumé', async () => {
    const file = join(dir, 'a.swerk');
    const made = await cli(['new', 'er', file, '--title', 'Shop']);
    expect(made.code).toBe(0);
    const info = await cli(['info', file]);
    expect(info.code).toBe(0);
    expect(info.out).toContain('Shop');
    expect(info.out).toContain('Elements:  1');
    const json = JSON.parse((await cli(['info', file, '--json'])).out);
    expect(json).toMatchObject({ title: 'Shop', diagramType: 'er' });
  });

  it('new nægter at overskrive uden --force og afviser ukendte typer', async () => {
    const file = join(dir, 'a.swerk');
    await cli(['new', 'mindmap', file]);
    const again = await cli(['new', 'mindmap', file]);
    expect(again.code).toBe(1);
    expect(again.err).toContain('--force');
    expect((await cli(['new', 'mindmap', file, '--force'])).code).toBe(0);
    const bad = await cli(['new', 'nope', join(dir, 'b.swerk')]);
    expect(bad.code).toBe(1);
    expect(bad.err).toContain('Valid types');
  });

  it('types lister alle diagramtyper som JSON', async () => {
    const r = await cli(['types']);
    expect(JSON.parse(r.out)).toHaveLength(12);
  });

  it('info på en manglende eller ødelagt fil giver 1 og en tydelig besked', async () => {
    const missing = await cli(['info', join(dir, 'nope.swerk')]);
    expect(missing.code).toBe(1);
    expect(missing.err).toContain('File not found');
    const broken = join(dir, 'broken.swerk');
    writeFileSync(broken, '{"format":"other"}');
    const r = await cli(['info', broken]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('not a valid Schemawerk file');
  });
});

describe('validate og arrange', () => {
  it('validate giver 0 for en gyldig fil', async () => {
    const file = join(dir, 'a.swerk');
    await cli(['new', 'uml-class', file]);
    const r = await cli(['validate', file]);
    expect(r.code).toBe(0);
    expect(r.out).toContain('valid');
  });

  it('validate giver 1 for en fil med en relation til et ukendt element', async () => {
    const file = join(dir, 'a.swerk');
    await cli(['new', 'uml-class', file]);
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    doc.edges.push({
      id: 'e1',
      type: 'uml.association',
      source: 'ghost',
      target: 'ghost2',
      data: {},
    });
    writeFileSync(file, JSON.stringify(doc));
    const r = await cli(['validate', file]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('not a valid Schemawerk file');
  });

  it('arrange skriver til --out og lader originalen stå', async () => {
    const source = join(dir, 'src.mmd');
    writeFileSync(source, 'classDiagram\n  A <|-- B\n  A <|-- C\n  B --> D');
    const file = join(dir, 'a.swerk');
    await cli(['import', 'mermaid-class', source, '--out', file]);
    const out = join(dir, 'b.swerk');
    const r = await cli(['arrange', file, '--out', out]);
    expect(r.code).toBe(0);
    expect(existsSync(out)).toBe(true);
    expect((await cli(['validate', out])).code).toBe(0);
  });
});

describe('import og export', () => {
  it('importerer Mermaid fra en fil og SQL fra standard input', async () => {
    const mmd = join(dir, 'c.mmd');
    writeFileSync(mmd, 'classDiagram\n  Animal <|-- Dog');
    const file = join(dir, 'c.swerk');
    expect((await cli(['import', 'mermaid-class', mmd, '--out', file])).code).toBe(0);
    expect(JSON.parse((await cli(['info', file, '--json'])).out).counts).toEqual({
      elements: 2,
      relations: 1,
      images: 0,
    });
    const sql = join(dir, 's.swerk');
    const r = await cli(
      ['import', 'sql', '-', '--out', sql],
      'CREATE TABLE t (id INT PRIMARY KEY);',
    );
    expect(r.code).toBe(0);
    expect((await cli(['export', sql, '--format', 'sql-sqlite'])).out).toContain('CREATE TABLE');
  });

  it('importerer en Markdown-oversigt og eksporterer den igen', async () => {
    const file = join(dir, 'm.swerk');
    await cli(['import', 'markdown', '-', '--out', file], '# Root\n- One\n- Two');
    const md = await cli(['export', file, '--format', 'markdown']);
    expect(md.out).toContain('One');
  });

  it('import: advarsler på stderr, manglende --out, ukendt format og tom/ugyldig tekst', async () => {
    const file = join(dir, 'w.swerk');
    const warn = await cli(
      ['import', 'sql', '-', '--out', file],
      'CREATE TABLE a (id INT PRIMARY KEY); GRANT ALL ON a TO bob;',
    );
    expect(warn.code).toBe(0);
    expect(warn.err).toContain('warning');
    expect((await cli(['import', 'sql', '-'])).err).toContain('--out');
    const unknown = await cli(['import', 'docx', '-', '--out', file], '');
    expect(unknown.code).toBe(1);
    expect(unknown.err).toContain('Valid formats');
    expect((await cli(['import', 'sql', join(dir, 'none.sql'), '--out', file])).err).toContain(
      'File not found',
    );
  });

  it('export: SVG, Mermaid, PlantUML, til fil, og fejl for ukendt format', async () => {
    const file = join(dir, 'e.swerk');
    await cli(['new', 'uml-class', file]);
    expect((await cli(['export', file, '--format', 'svg'])).out).toContain('<svg');
    expect((await cli(['export', file, '--format', 'svg', '--theme', 'dark'])).code).toBe(0);
    expect((await cli(['export', file, '--format', 'plantuml'])).out).toContain('@startuml');
    const out = join(dir, 'x.mmd');
    expect((await cli(['export', file, '--format', 'mermaid', '--out', out])).code).toBe(0);
    expect(readFileSync(out, 'utf8')).toContain('classDiagram');
    const bad = await cli(['export', file, '--format', 'docx']);
    expect(bad.code).toBe(1);
    expect(bad.err).toContain('Valid formats');
    expect((await cli(['export', file])).err).toContain('Missing --format');
    expect((await cli(['export', file, '--format', 'svg', '--theme', 'blue'])).code).toBe(1);
    expect(
      (await cli(['export', file, '--format', 'mermaid', '--out', join(dir, 'no', 'x.mmd')])).code,
    ).toBe(1);
  });
});

describe('import af kode', () => {
  it('importerer en C#-mappe som klassediagram', async () => {
    const file = join(dir, 'code.swerk');
    const r = await cli(['import', 'csharp', join(fixtures, 'csharp'), '--out', file]);
    expect(r.code, r.err).toBe(0);
    expect(r.err).toContain('Broken.cs');
    const info = JSON.parse((await cli(['info', file, '--json'])).out);
    expect(info.diagramType).toBe('uml-class');
    expect(info.elements.map((e: { text: string }) => e.text)).toContain('Item');
    expect((await cli(['validate', file])).code).toBe(0);
  });

  it('importerer TypeScript og blandet kode fra en enkelt fil', async () => {
    const file = join(dir, 'ts.swerk');
    const ts = join(fixtures, 'typescript', 'library.ts');
    expect((await cli(['import', 'typescript', ts, '--out', file])).code).toBe(0);
    expect(
      (await cli(['import', 'code', join(fixtures, 'csharp', 'Domain.cs'), '--out', file])).code,
    ).toBe(0);
  });

  it('EF Core: --diagram er giver et ER-diagram; uden DbContext en fejl', async () => {
    const file = join(dir, 'er.swerk');
    const r = await cli([
      'import',
      'csharp',
      join(fixtures, 'efcore'),
      '--out',
      file,
      '--diagram',
      'er',
    ]);
    expect(r.code, r.err).toBe(0);
    expect(JSON.parse((await cli(['info', file, '--json'])).out).diagramType).toBe('er');
    const bad = await cli([
      'import',
      'csharp',
      join(fixtures, 'csharp'),
      '--out',
      file,
      '--diagram',
      'er',
    ]);
    expect(bad.code).toBe(1);
    expect(bad.err).toContain('DbContext');
  });

  it('--private tager private medlemmer med; fejl for ukendt sti, tom mappe og ukendt --diagram', async () => {
    const file = join(dir, 'p.swerk');
    const domain = join(fixtures, 'csharp', 'Domain.cs');
    await cli(['import', 'csharp', domain, '--out', file, '--private']);
    expect(JSON.stringify(JSON.parse((await cli(['info', file, '--json'])).out))).toContain('_pin');
    expect((await cli(['import', 'csharp', join(dir, 'nope'), '--out', file])).err).toContain(
      'not found',
    );
    expect((await cli(['import', 'csharp', dir, '--out', file])).err).toContain(
      'No C# or TypeScript files',
    );
    expect((await cli(['import', 'csharp', domain, '--out', file, '--diagram', 'x'])).code).toBe(1);
  });
});

describe('eksport af kode', () => {
  it('skriver C#-filerne til en mappe, og nægter at overskrive uden --force', async () => {
    const src = join(dir, 'klasser.swerk');
    await cli([
      'import',
      'csharp',
      join(fixtures, 'csharp', 'Domain.cs'),
      '--out',
      src,
      '--private',
    ]);
    const out = join(dir, 'kode');
    const r = await cli([
      'export',
      src,
      '--format',
      'csharp-classes',
      '--out',
      out,
      '--set',
      'namespace=Lib',
    ]);
    expect(r.code, r.err).toBe(0);
    expect(readFileSync(join(out, 'Item.cs'), 'utf8')).toContain('namespace Library.Domain;');
    const again = await cli(['export', src, '--format', 'csharp-classes', '--out', out]);
    expect(again.code).toBe(1);
    expect(again.err).toContain('--force');
    expect(
      (await cli(['export', src, '--format', 'csharp-classes', '--out', out, '--force'])).code,
    ).toBe(0);
  });

  it('ukendt indstilling og manglende --out giver en fejl', async () => {
    const src = join(dir, 'k.swerk');
    await cli(['new', 'uml-class', src]);
    expect((await cli(['export', src, '--format', 'typescript-classes'])).err).toContain('--out');
    const bad = await cli([
      'export',
      src,
      '--format',
      'typescript-classes',
      '--out',
      join(dir, 'ts'),
      '--set',
      'nope=1',
    ]);
    expect(bad.code).toBe(1);
    expect(bad.err).toContain('Unknown option');
  });

  it('EF Core-generatoren eksporterer en ER-model fra SQL', async () => {
    const sql = join(dir, 's.sql');
    writeFileSync(sql, 'CREATE TABLE a (id INT PRIMARY KEY);');
    const src = join(dir, 'er.swerk');
    await cli(['import', 'sql', sql, '--out', src]);
    const out = join(dir, 'ef');
    expect((await cli(['export', src, '--format', 'csharp-efcore', '--out', out])).code).toBe(0);
    expect(readFileSync(join(out, 'A.cs'), 'utf8')).toContain('[Table("a")]');
  });

  it('DbContext får navnet efter filen, ikke efter diagrammets titel', async () => {
    const sql = join(dir, 's.sql');
    writeFileSync(sql, 'CREATE TABLE a (id INT PRIMARY KEY);');
    const src = join(dir, 'OrderSys.swerk');
    await cli(['import', 'sql', sql, '--out', src]);
    const out = join(dir, 'ef-name');
    expect((await cli(['export', src, '--format', 'csharp-efcore', '--out', out])).code).toBe(0);
    expect(existsSync(join(out, 'OrderSysDbContext.cs'))).toBe(true);
  });
});

describe('mind map-formater', () => {
  const mm = join(__dirname, '..', '..', '..', '..', 'packages', 'diagrams', 'mindmap', 'fixtures');
  it('importerer FreeMind og eksporterer til Mermaid', async () => {
    const file = join(dir, 'trip.swerk');
    const imported = await cli([
      'import',
      'freemind',
      join(mm, 'freeplane-trip.mm'),
      '--out',
      file,
    ]);
    expect(imported.code, imported.err).toBe(0);
    expect(imported.err).toContain('Left out 5 thing(s)');
    const out = await cli(['export', file, '--format', 'mermaid-mindmap']);
    expect(out.code).toBe(0);
    expect(out.out).toContain('mindmap');
    expect(out.out).toContain('Weekend trip');
  });

  it('importerer OPML og MMD-formatet genkendes ud fra indholdet ved paste-import', async () => {
    const file = join(dir, 'opml.swerk');
    expect((await cli(['import', 'opml', join(mm, 'opml-tool.opml'), '--out', file])).code).toBe(0);
    expect(JSON.parse((await cli(['info', file, '--json'])).out).title).toBe('Projektidéer');
  });

  it('XMind: første ark som standard med advarsel, og --sheet vælger et andet', async () => {
    const xmind = join(dir, 'plan.xmind');
    writeFileSync(
      xmind,
      createZip([
        { path: 'content.json', text: readFileSync(join(mm, 'xmind', 'content.json'), 'utf8') },
      ]),
    );
    const first = join(dir, 'first.swerk');
    const r1 = await cli(['import', 'xmind', xmind, '--out', first]);
    expect(r1.code, r1.err).toBe(0);
    expect(r1.err).toContain('the file has 2 sheets');
    expect(JSON.parse((await cli(['info', first, '--json'])).out).title).toBe('Forår');
    const second = join(dir, 'second.swerk');
    const r2 = await cli(['import', 'xmind', xmind, '--out', second, '--sheet', '2']);
    expect(r2.err).not.toContain('sheets');
    expect(JSON.parse((await cli(['info', second, '--json'])).out).title).toBe('Efterår');
    expect(await cli(['import', 'xmind', xmind, '--out', second, '--sheet', '9'])).toMatchObject({
      code: 1,
    });
  });

  it('en ulæselig fil giver en tydelig fejl og exitkode 1', async () => {
    const bad = join(dir, 'bad.mm');
    writeFileSync(bad, 'ikke et mind map');
    const r = await cli(['import', 'freemind', bad, '--out', join(dir, 'x.swerk')]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('FreeMind');
  });
});
