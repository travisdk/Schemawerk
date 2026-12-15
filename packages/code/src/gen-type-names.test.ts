// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setLocale } from '@schemawerk/core';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { createCodeExportService } from './gen-service';

beforeAll(() => setLocale('da'));

const service = createCodeExportService();
const gen = (id: string) => {
  const g = service.generatorsFor('uml-class').find((x) => x.id === id);
  if (!g) throw new Error(`mangler ${id}`);
  return g;
};

function classDoc(
  nodes: [string, string, Record<string, unknown>][],
  edges: DiagramEdge[] = [],
): DiagramDocument {
  return {
    id: 'd',
    diagramType: 'uml-class',
    schemaVersion: 2,
    nodes: nodes.map(
      ([id, text, data]) =>
        ({ id, type: 'uml.class', text, data: { x: 0, y: 0, ...data } }) as DiagramNode,
    ),
    edges,
    styles: {},
    metadata: { title: 'T', createdAt: '', modifiedAt: '' },
  };
}

const text = (files: readonly { path: string; text: string }[], path: string) =>
  files.find((f) => f.path === path)?.text ?? '';

const SAMPLE: [string, string, Record<string, unknown>][] = [
  [
    '1',
    'Person',
    { attributes: ['+ name: String', '+ age: Int', '+ active: Boolean', '+ tag: bool'] },
  ],
];

describe('typenavne i C#: uanset store og små bogstaver', () => {
  it('String, Int, Integer, Boolean og Bool bliver til de indbyggede typer', () => {
    const doc = classDoc([
      [
        '1',
        'Person',
        {
          attributes: [
            '+ Name: String',
            '+ Age: Int',
            '+ Count: Integer',
            '+ Active: Boolean',
            '+ Ok: Bool',
          ],
        },
      ],
    ]);
    const { files, warnings } = gen('csharp-classes').generate(doc, { namespace: '' });
    const person = text(files, 'Person.cs');
    expect(person).toContain('public string Name {');
    expect(person).toContain('public int Age {');
    expect(person).toContain('public int Count {');
    expect(person).toContain('public bool Active {');
    expect(person).toContain('public bool Ok {');
    expect(person).not.toMatch(/\b(String|Int|Integer|Boolean|Bool)\b/);
    expect(warnings).toEqual([]);
  });

  it('samlinger og klasser i diagrammet bevares, og en parameter/typeparameter giver ingen advarsel', () => {
    const doc = classDoc([
      ['1', 'Item', { attributes: ['+ id: int'] }],
      [
        '2',
        'Box<T>',
        { attributes: ['+ Value: T', '+ Items: List<Item>', '+ Owner: Item', '+ More: Item[]'] },
      ],
    ]);
    const { files, warnings } = gen('csharp-classes').generate(doc, { namespace: '' });
    const box = text(files, 'Box.cs');
    expect(box).toContain('public T Value {');
    expect(box).toContain('public List<Item> Items {');
    expect(box).toContain('public Item Owner {');
    expect(warnings).toEqual([]);
  });

  it('en type der hverken er indbygget, en samling eller i diagrammet, får en advarsel', () => {
    const doc = classDoc([['1', 'Person', { attributes: ['+ Homepage: Uri', '+ Dato: Dato'] }]]);
    const { files, warnings } = gen('csharp-classes').generate(doc, { namespace: '' });
    expect(text(files, 'Person.cs')).toContain('public Uri Homepage {');
    expect(warnings.some((w) => w.includes('Uri'))).toBe(true);
    expect(warnings.some((w) => w.includes('Dato'))).toBe(true);
  });

  it('en klasse der hedder som en indbygget type, bevarer sit navn', () => {
    const doc = classDoc([
      ['1', 'Date', { attributes: ['+ Day: int'] }],
      ['2', 'Event', { attributes: ['+ When: Date'] }],
    ]);
    const { files } = gen('csharp-classes').generate(doc, { namespace: '' });
    expect(text(files, 'Event.cs')).toContain('public Date When {');
  });
});

describe('typenavne i TypeScript: uanset store og små bogstaver', () => {
  it('String, Int, Integer, Boolean og Bool bliver til string, number og boolean', () => {
    const { files, warnings } = gen('typescript-classes').generate(classDoc(SAMPLE), {
      layout: 'per-type',
      enums: 'enum',
      module: '',
    });
    const person = text(files, 'person.ts');
    expect(person).toContain('name!: string;');
    expect(person).toContain('age!: number;');
    expect(person).toContain('active!: boolean;');
    expect(person).toContain('tag!: boolean;');
    expect(warnings).toEqual([]);
  });

  it('en type der ikke kendes, får en advarsel', () => {
    const doc = classDoc([['1', 'Person', { attributes: ['+ homepage: Uri'] }]]);
    const { warnings } = gen('typescript-classes').generate(doc, {
      layout: 'per-type',
      enums: 'enum',
      module: '',
    });
    expect(warnings.some((w) => w.includes('Uri'))).toBe(true);
  });

  it('relationer mellem klasser giver ingen advarsel om typen', () => {
    const doc = classDoc(
      [
        ['1', 'Person', { attributes: ['+ address: Address'] }],
        ['2', 'Address', { attributes: ['+ city: string'] }],
      ],
      [{ id: 'e', type: 'uml.association', source: '1', target: '2', data: {} } as DiagramEdge],
    );
    const { warnings } = gen('typescript-classes').generate(doc, {
      layout: 'per-type',
      enums: 'enum',
      module: '',
    });
    expect(warnings).toEqual([]);
  });
});
