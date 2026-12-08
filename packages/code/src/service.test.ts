// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createRegistry, type DiagramDocument } from '@schemawerk/core';
import { createErType } from '@schemawerk/diagram-er';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createCodeImportService, languageOf } from './service';
import { fixture, nodeWasm } from './test-utils';

const service = createCodeImportService(nodeWasm);
const registry = createRegistry<unknown>([createUmlClassType({}), createErType({})]);
const base = {
  languages: ['csharp', 'typescript'] as const,
  includePrivate: false,
  target: 'class' as const,
};

const valid = (doc: DiagramDocument) => {
  const issues = registry.get(doc.diagramType)?.validate(doc) ?? [];
  expect(issues.filter((i) => i.severity !== 'warning')).toEqual([]);
};
const node = (doc: DiagramDocument, text: string) => doc.nodes.find((n) => n.text === text);

describe('kodeimport: klassediagram', () => {
  it('importerer en C#-mappe med navnerum, arv og associationer, og dokumentet er gyldigt', async () => {
    const { document, warnings } = await service.import(fixture('csharp'), {
      ...base,
      languages: ['csharp'],
    });
    valid(document);
    expect(document.diagramType).toBe('uml-class');
    expect(node(document, 'Item')?.data.namespace).toBe('Library.Domain');
    const edgeTypes = document.edges.map((e) => e.type);
    expect(edgeTypes).toContain('uml.generalization');
    expect(edgeTypes).toContain('uml.realization');
    expect(warnings.some((w) => w.includes('Broken.cs'))).toBe(true);
    expect(document.nodes.every((n) => typeof n.data.x === 'number')).toBe(true);
  });

  it('private medlemmer kommer kun med når der bedes om det', async () => {
    const files = fixture('csharp').filter((f) => f.path === 'Domain.cs');
    const without = await service.import(files, { ...base, languages: ['csharp'] });
    const withPrivate = await service.import(files, {
      ...base,
      languages: ['csharp'],
      includePrivate: true,
    });
    const attrs = (d: DiagramDocument) =>
      (node(d, 'Member')?.data.attributes as string[]).join('|');
    expect(attrs(without.document)).not.toContain('_pin');
    expect(attrs(withPrivate.document)).toContain('- _pin: string');
  });

  it('importerer TypeScript med moduler, navnerum, generics og tupler', async () => {
    const { document } = await service.import(fixture('typescript'), {
      ...base,
      languages: ['typescript'],
    });
    valid(document);
    expect(node(document, 'Item')?.data.module).toBe('library');
    expect(node(document, 'Point')?.data.namespace).toBe('Geometry');
    expect(node(document, 'Repository<T>')).toBeDefined();
    expect(document.edges.some((e) => e.data.targetLabel === '1..*')).toBe(true);
  });

  it('sprogvalget begrænser hvilke filer der læses', async () => {
    const files = [...fixture('csharp'), ...fixture('typescript')];
    const only = await service.import(files, { ...base, languages: ['typescript'] });
    expect(node(only.document, 'IBorrowable')).toBeUndefined();
    expect(node(only.document, 'Borrowable')).toBeDefined();
  });

  it('afviser filer uden typer med en forklarende fejl', async () => {
    await expect(service.import([{ path: 'a.cs', text: '// intet' }], base)).rejects.toThrow(
      /No classes/,
    );
    await expect(service.import([{ path: 'a.txt', text: 'class A {}' }], base)).rejects.toThrow(
      /No classes/,
    );
  });
});

describe('kodeimport: EF Core til ER-diagram', () => {
  it('bygger et gyldigt ER-diagram med relationer', async () => {
    const files = fixture('efcore');
    const analysis = await service.analyze(files);
    expect(analysis).toMatchObject({
      hasDbContext: true,
      hasModelSnapshot: false,
      files: { csharp: 2 },
    });
    const { document, warnings } = await service.import(files, { ...base, target: 'er' });
    valid(document);
    expect(document.diagramType).toBe('er');
    expect(document.nodes).toHaveLength(5);
    expect(document.edges).toHaveLength(4);
    expect(warnings).toEqual([]);
  });

  it('uden DbContext giver ER-valget en fejl, og analysen siger det', async () => {
    const files = fixture('csharp');
    expect((await service.analyze(files)).hasDbContext).toBe(false);
    await expect(service.import(files, { ...base, target: 'er' })).rejects.toThrow(/DbContext/);
  });
});

describe('languageOf', () => {
  it('genkender endelser og springer byggemapper og .d.ts over', () => {
    expect(languageOf('src/A.cs')).toBe('csharp');
    expect(languageOf('src/a.tsx')).toBe('typescript');
    expect(languageOf('obj/Debug/A.cs')).toBeNull();
    expect(languageOf('node_modules/x/a.ts')).toBeNull();
    expect(languageOf('types/a.d.ts')).toBeNull();
    expect(languageOf('readme.md')).toBeNull();
  });
});
