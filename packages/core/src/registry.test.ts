// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramType, TextImport } from './diagram-type';
import { createRegistry } from './registry';

function fakeType(id: string, importerIds: readonly string[] = []): DiagramType {
  const textImports: TextImport[] = importerIds.map((importerId) => ({
    id: importerId,
    label: importerId,
    extensions: ['txt'],
    import: () => {
      throw new Error('ikke brugt');
    },
  }));
  return { id, textImports } as unknown as DiagramType;
}

describe('createRegistry', () => {
  it('finder typerne på id og bruger den første som standard', () => {
    const registry = createRegistry([fakeType('a'), fakeType('b')]);
    expect(registry.get('b')?.id).toBe('b');
    expect(registry.get('c')).toBeUndefined();
    expect(registry.defaultType.id).toBe('a');
  });

  it('kræver mindst én type', () => {
    expect(() => createRegistry([])).toThrow(/At least one/);
  });

  it('afviser en type, der registreres to gange', () => {
    expect(() => createRegistry([fakeType('a'), fakeType('a')])).toThrow(/"a" is registered twice/);
  });

  it('afviser to tekstimportører med samme id, også på tværs af typer', () => {
    expect(() =>
      createRegistry([fakeType('a', ['plantuml']), fakeType('b', ['plantuml'])]),
    ).toThrow(/importer "plantuml" is registered twice/);
    expect(() => createRegistry([fakeType('a', ['x', 'x'])])).toThrow(/importer "x"/);
    expect(() =>
      createRegistry([fakeType('a', ['plantuml']), fakeType('b', ['plantuml-state'])]),
    ).not.toThrow();
  });
});
