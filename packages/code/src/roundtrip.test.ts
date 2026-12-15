// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createCodeImportService } from './service';
import { createCodeExportService } from './gen-service';
import { readClassView } from './view';
import { classSignature, erSignature, reimport } from './test-signatures';
import { fixture, nodeWasm } from './test-utils';
import { createRegistry, type DiagramDocument } from '@schemawerk/core';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createErType } from '@schemawerk/diagram-er';

const exporter = createCodeExportService();
const importer = createCodeImportService(nodeWasm);
const generator = (type: string, id: string) => {
  const g = exporter.generatorsFor(type).find((x) => x.id === id);
  if (!g) throw new Error(`no generator ${id}`);
  return g;
};

/** Et klassediagram importeret fra kode (med private medlemmer, så intet mangler). */
async function classDiagramFrom(
  language: 'csharp' | 'typescript',
  folder: string,
  file?: string,
): Promise<DiagramDocument> {
  const files = fixture(folder).filter((f) =>
    file ? f.path === file : f.path.endsWith(language === 'csharp' ? '.cs' : '.ts'),
  );
  const r = await importer.import(files, {
    languages: [language],
    includePrivate: true,
    target: 'class',
  });
  return r.document;
}

async function erDiagramFrom(): Promise<DiagramDocument> {
  const r = await importer.import(fixture('efcore'), {
    languages: ['csharp'],
    includePrivate: true,
    target: 'er',
  });
  return r.document;
}

describe('round trip: C# klassediagram', () => {
  it('genereret C# importeres igen til det samme klassediagram', async () => {
    const doc = await classDiagramFrom('csharp', 'csharp', 'Domain.cs');
    const { files, warnings } = generator('uml-class', 'csharp-classes').generate(doc, {
      namespace: '',
      pascalMembers: false,
    });
    expect(warnings).toEqual([]);
    const back = await reimport(files, 'csharp', 'class');
    expect(classSignature(back.document, { ignoreNamespace: false })).toEqual(
      classSignature(doc, { ignoreNamespace: false }),
    );
  });

  it('navnerum, abstrakte klasser, interfaces, records, structs og enums overlever', async () => {
    const doc = await classDiagramFrom('csharp', 'csharp', 'Domain.cs');
    const { files } = generator('uml-class', 'csharp-classes').generate(doc, {
      namespace: '',
      pascalMembers: false,
    });
    const text = files.map((f) => f.text).join('\n');
    expect(text).toContain('namespace Library.Domain;');
    expect(text).toContain('public abstract class Item');
    expect(text).toContain('public interface IBorrowable');
    expect(text).toContain('public record Address');
    expect(text).toContain('public struct Point');
    expect(text).toContain('public enum Genre');
  });
});

describe('round trip: TypeScript klassediagram', () => {
  it('genereret TypeScript importeres igen til det samme klassediagram (én fil pr. type)', async () => {
    const doc = await classDiagramFrom('typescript', 'typescript');
    const { files } = generator('uml-class', 'typescript-classes').generate(doc, {});
    const back = await reimport(files, 'typescript', 'class');
    expect(classSignature(back.document, { ignoreNamespace: true })).toEqual(
      classSignature(doc, { ignoreNamespace: true }),
    );
  });

  it('samme resultat når alt ligger i én fil', async () => {
    const doc = await classDiagramFrom('typescript', 'typescript');
    const { files } = generator('uml-class', 'typescript-classes').generate(doc, {
      layout: 'single',
      module: 'model',
    });
    expect(files).toHaveLength(1);
    const back = await reimport(files, 'typescript', 'class');
    expect(classSignature(back.document, { ignoreNamespace: true })).toEqual(
      classSignature(doc, { ignoreNamespace: true }),
    );
  });
});

describe('round trip: EF Core ER-diagram', () => {
  it('genereret C# med EF Core importeres igen til det samme ER-diagram', async () => {
    const doc = await erDiagramFrom();
    const { files, warnings } = generator('er', 'csharp-efcore').generate(doc, {
      namespace: 'Shop.Data',
    });
    expect(warnings).toEqual([]);
    const back = await reimport(files, 'csharp', 'er');
    expect(erSignature(back.document)).toEqual(erSignature(doc));
  });
});

describe('round trip: genererede diagrammer er gyldige', () => {
  it('ER-genereringen tegner en DbContext, DbSet og OnModelCreating', async () => {
    const doc = await erDiagramFrom();
    const { files } = generator('er', 'csharp-efcore').generate(doc, { namespace: '' });
    const context = files.find((f) => f.text.includes(': DbContext'));
    expect(context?.text).toContain('public DbSet<Customer> Customers');
    expect(context?.text).toContain('OnModelCreating');
  });

  it('klassediagrammet kan også valideres af diagramtypen', async () => {
    const doc = await classDiagramFrom('csharp', 'csharp', 'Domain.cs');
    const type = createRegistry([createUmlClassType({}), createErType({})]).get('uml-class');
    expect(type?.validate(doc).filter((i) => i.severity !== 'warning')).toEqual([]);
    expect(readClassView(doc).classes.length).toBeGreaterThan(5);
  });
});
