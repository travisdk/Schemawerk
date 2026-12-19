// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setLocale } from '@schemawerk/core';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { fromSql } from '@schemawerk/diagram-er';
import { createCodeExportService } from './gen-service';

// Advarslerne oversættes; her læses de på dansk.
beforeAll(() => setLocale('da'));

const service = createCodeExportService();
const gen = (diagramType: string, id: string) => {
  const g = service.generatorsFor(diagramType).find((x) => x.id === id);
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

describe('tjenesten', () => {
  it('giver generatorerne for klassediagrammer og ER-diagrammer, og ingen for andre typer', () => {
    expect(service.generatorsFor('uml-class').map((g) => g.id)).toEqual([
      'csharp-classes',
      'typescript-classes',
    ]);
    expect(service.generatorsFor('er').map((g) => g.id)).toEqual(['csharp-efcore']);
    expect(service.generatorsFor('mindmap')).toEqual([]);
  });

  it('en indstilling med en værdi af forkert type bruger standarden', () => {
    const doc = classDoc([['a', 'A', { attributes: ['+ x: int'] }]]);
    const { files } = gen('uml-class', 'typescript-classes').generate(doc, {
      layout: 42 as unknown as string,
      enums: true as unknown as string,
      module: '',
    });
    expect(files.map((f) => f.path)).toEqual(['a.ts']);
  });
});

describe('C#-klasser', () => {
  const doc = classDoc(
    [
      ['1', 'Base', { stereotype: 'abstract', operations: ['{abstract} + Run(): void'] }],
      [
        '2',
        'Child',
        {
          namespace: 'App.Model',
          attributes: ['- id: int', '+ Name: string', '+ Tags: string?'],
          operations: ['+ Run(): void'],
        },
      ],
      ['3', 'Alpha', { stereotype: 'interface', operations: ['+ Go(): int'] }],
      ['4', 'Rec', { stereotype: 'record', attributes: ['+ Value: int'] }],
      ['5', 'Pt', { stereotype: 'struct', attributes: ['+ X: double'] }],
      ['6', 'Kind', { stereotype: 'enumeration', attributes: ['Red', 'Green = 2'] }],
    ],
    [
      { id: 'e1', type: 'uml.generalization', source: '2', target: '1', data: {} },
      { id: 'e2', type: 'uml.realization', source: '1', target: '3', data: {} },
    ],
  );

  it('navnerum på elementet, egne using-linjer, og en abstrakt basisklasse', () => {
    const r = gen('uml-class', 'csharp-classes').generate(doc, {
      namespace: 'Fallback',
      pascalMembers: false,
    });
    expect(text(r.files, 'Child.cs')).toContain('namespace App.Model;');
    expect(text(r.files, 'Base.cs')).toContain('namespace Fallback;');
    expect(text(r.files, 'Base.cs')).toContain('public abstract class Base : Alpha');
    expect(text(r.files, 'Child.cs')).toContain('public class Child : Base');
  });

  it('stereotyper: interface, record, struct og enum', () => {
    const r = gen('uml-class', 'csharp-classes').generate(doc, {
      namespace: '',
      pascalMembers: false,
    });
    expect(text(r.files, 'Alpha.cs')).toContain('public interface Alpha');
    expect(text(r.files, 'Rec.cs')).toContain('public record Rec');
    expect(text(r.files, 'Pt.cs')).toContain('public struct Pt');
    expect(text(r.files, 'Kind.cs')).toContain('Green = 2,');
  });

  it('nullable, initialisering og override', () => {
    const r = gen('uml-class', 'csharp-classes').generate(doc, {
      namespace: '',
      pascalMembers: false,
    });
    const child = text(r.files, 'Child.cs');
    expect(child).toContain('private int id { get; set; }');
    expect(child).toContain('public string Name { get; set; } = string.Empty;');
    expect(child).toContain('public string? Tags { get; set; }');
    expect(child).toContain('public override void Run()');
  });

  it('«by id» giver kun id-egenskaben, en almindelig association giver navigationen', () => {
    const d = classDoc(
      [
        ['o', 'Order', {}],
        ['c', 'Customer', { attributes: ['+ Id: Guid'] }],
      ],
      [
        {
          id: 'x',
          type: 'uml.directed-association',
          source: 'o',
          target: 'c',
          data: { label: '«by id» CustomerId', targetLabel: '1' },
        },
        {
          id: 'y',
          type: 'uml.directed-association',
          source: 'o',
          target: 'c',
          data: { label: 'Customer', targetLabel: '1' },
        },
      ],
    );
    const order = text(
      gen('uml-class', 'csharp-classes').generate(d, { namespace: '', pascalMembers: false }).files,
      'Order.cs',
    );
    expect(order).toContain('public Guid CustomerId { get; set; }');
    expect(order).toContain('public Customer Customer { get; set; }');
  });

  it('multiplicitet: 0..1 er nullable, 0..* er List, og 1..* får MinLength', () => {
    const d = classDoc(
      [
        ['a', 'A', {}],
        ['b', 'B', {}],
      ],
      [
        {
          id: 'x',
          type: 'uml.directed-association',
          source: 'a',
          target: 'b',
          data: { label: 'one', targetLabel: '0..1' },
        },
        {
          id: 'y',
          type: 'uml.directed-association',
          source: 'a',
          target: 'b',
          data: { label: 'many', targetLabel: '0..*' },
        },
        {
          id: 'z',
          type: 'uml.directed-association',
          source: 'a',
          target: 'b',
          data: { label: 'some', targetLabel: '1..*' },
        },
      ],
    );
    const a = text(
      gen('uml-class', 'csharp-classes').generate(d, { namespace: '', pascalMembers: false }).files,
      'A.cs',
    );
    expect(a).toContain('public B? one { get; set; }');
    expect(a).toContain('public List<B> many { get; set; } = new();');
    expect(a).toContain('[MinLength(1)]');
  });

  it('komposition markeres med en @uml-kommentar', () => {
    const d = classDoc(
      [
        ['a', 'Car', {}],
        ['b', 'Engine', {}],
      ],
      [
        {
          id: 'x',
          type: 'uml.composition',
          source: 'a',
          target: 'b',
          data: { label: 'engine', targetLabel: '1' },
        },
      ],
    );
    const car = text(
      gen('uml-class', 'csharp-classes').generate(d, { namespace: '', pascalMembers: false }).files,
      'Car.cs',
    );
    expect(car).toContain('// @uml composition');
    expect(car).toContain('public Engine engine { get; set; } = null!;');
  });

  it('metoder med parametre, standardværdi og krop der kaster', () => {
    const d = classDoc([
      [
        'a',
        'Svc',
        { operations: ['+ Find<T>(id: int, strict: bool = false): T?', '+ Svc(name: string)'] },
      ],
    ]);
    const svc = text(
      gen('uml-class', 'csharp-classes').generate(d, { namespace: '', pascalMembers: false }).files,
      'Svc.cs',
    );
    expect(svc).toContain('public T? Find<T>(int id, bool strict = false)');
    expect(svc).toContain('public Svc(string name)');
    expect(svc.match(/NotImplementedException/g)?.length).toBe(2);
  });

  it('advarsler: ukendt stereotype, interface-metode som ikke implementeres, og ikke-udtrykkelige forbindelser', () => {
    const d = classDoc(
      [
        ['a', 'Weird', { stereotype: 'service' }],
        ['b', 'Impl', {}],
        ['c', 'IThing', { stereotype: 'interface', operations: ['+ Do(): void'] }],
      ],
      [
        { id: 'x', type: 'uml.realization', source: 'b', target: 'c', data: {} },
        { id: 'y', type: 'uml.note-link', source: 'a', target: 'b', data: {} },
      ],
    );
    const { warnings } = gen('uml-class', 'csharp-classes').generate(d, {
      namespace: '',
      pascalMembers: false,
    });
    expect(warnings.some((w) => w.includes('«service»'))).toBe(true);
    expect(warnings.some((w) => w.includes('implementerer ikke IThing.Do'))).toBe(true);
  });
});

describe('TypeScript-klasser', () => {
  const doc = classDoc(
    [
      [
        '1',
        'Base',
        {
          stereotype: 'abstract',
          attributes: ['# id: number'],
          operations: ['{abstract} + run(): void'],
        },
      ],
      [
        '2',
        'Child',
        {
          attributes: ['+ name: string', '- secret: string', '+ note: string?'],
          operations: ['+ run(): void'],
        },
      ],
      ['3', 'Kind', { stereotype: 'enumeration', attributes: ['Red', 'Green = 2'] }],
    ],
    [{ id: 'e', type: 'uml.generalization', source: '2', target: '1', data: {} }],
  );

  it('én fil pr. type med imports mellem filerne', () => {
    const r = gen('uml-class', 'typescript-classes').generate(doc, {
      layout: 'per-type',
      enums: 'enum',
      module: 'model',
    });
    expect(r.files.map((f) => f.path).sort()).toEqual(['base.ts', 'child.ts', 'kind.ts']);
    expect(text(r.files, 'child.ts')).toContain("import { Base } from './base';");
    expect(text(r.files, 'child.ts')).toContain('export class Child extends Base');
  });

  it('alt i én fil uden imports', () => {
    const r = gen('uml-class', 'typescript-classes').generate(doc, {
      layout: 'single',
      enums: 'enum',
      module: 'model',
    });
    expect(r.files.map((f) => f.path)).toEqual(['model.ts']);
    expect(r.files[0]?.text).not.toContain('import ');
  });

  it('valgfri og nullable felter, private, og en ikke-initialiseret egenskab får !', () => {
    const r = gen('uml-class', 'typescript-classes').generate(doc, {
      layout: 'single',
      enums: 'enum',
      module: 'm',
    });
    const t = r.files[0]?.text ?? '';
    expect(t).toContain('note?: string;');
    expect(t).toContain('private secret!: string;');
    expect(t).toContain('name!: string;');
    expect(t).toContain('abstract run(): void;');
  });

  it('union-typer for enums, med advarsel om at de ikke læses tilbage', () => {
    const r = gen('uml-class', 'typescript-classes').generate(doc, {
      layout: 'single',
      enums: 'union',
      module: 'm',
    });
    expect(r.files[0]?.text).toContain('export type Kind = "Red" | "Green";');
    expect(r.warnings.some((w) => w.includes('union-typer'))).toBe(true);
  });

  it('tupler for 1..* og arrays for 0..*', () => {
    const d = classDoc(
      [
        ['a', 'A', {}],
        ['b', 'B', {}],
      ],
      [
        {
          id: 'x',
          type: 'uml.directed-association',
          source: 'a',
          target: 'b',
          data: { label: 'bs', targetLabel: '1..*' },
        },
        {
          id: 'y',
          type: 'uml.directed-association',
          source: 'b',
          target: 'a',
          data: { label: 'as', targetLabel: '0..*' },
        },
      ],
    );
    const r = gen('uml-class', 'typescript-classes').generate(d, {
      layout: 'single',
      enums: 'enum',
      module: 'm',
    });
    expect(r.files[0]?.text).toContain('bs!: [B, ...B[]];');
    expect(r.files[0]?.text).toContain('as!: A[];');
  });

  it('record og struct er advaret om', () => {
    const d = classDoc([['a', 'R', { stereotype: 'record' }]]);
    const r = gen('uml-class', 'typescript-classes').generate(d, {
      layout: 'single',
      enums: 'enum',
      module: 'm',
    });
    expect(r.warnings.some((w) => w.includes('record'))).toBe(true);
  });
});

describe('C# med EF Core', () => {
  const sql = `CREATE TABLE customers (id INT PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, credit DECIMAL(10,2) NULL);
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id INT NOT NULL REFERENCES customers(id), placed TIMESTAMP NOT NULL, note VARCHAR(40), active BOOLEAN DEFAULT 1, body BLOB NOT NULL);`;
  const doc = fromSql(sql).document;

  it('entiteter får [Table], DbSet og en DbContext', () => {
    const { files } = gen('er', 'csharp-efcore').generate(doc, { namespace: 'Shop' });
    expect(text(files, 'Customer.cs')).toContain('[Table("customers")]');
    expect(text(files, 'Order.cs')).toContain('[Table("orders")]');
    const context = files.find((f) => f.text.includes(': DbContext'))?.text ?? '';
    expect(context).toContain('public DbSet<Customer> Customers');
    expect(context).toContain('namespace Shop;');
  });

  it('kolonner: MaxLength, Required og Column med TypeName for datatyper der ikke er standard', () => {
    const { files } = gen('er', 'csharp-efcore').generate(doc, { namespace: '' });
    const customer = text(files, 'Customer.cs');
    expect(customer).toContain('[Key]');
    expect(customer).toContain('[MaxLength(255)]');
    expect(customer).toContain('public decimal? Credit { get; set; }');
    expect(text(files, 'Order.cs')).toContain('[Required]');
    expect(text(files, 'Order.cs')).toContain('[MaxLength(40)]');
  });

  it('relationer: FK-attribut, navigation og samling; unik kolonne i OnModelCreating', () => {
    const { files } = gen('er', 'csharp-efcore').generate(doc, { namespace: '' });
    const order = text(files, 'Order.cs');
    expect(order).toContain('[ForeignKey(nameof(Customer))]');
    expect(order).toContain('public Customer Customer { get; set; } = null!;');
    expect(text(files, 'Customer.cs')).toContain(
      'public ICollection<Order> Orders { get; set; } = new List<Order>();',
    );
    const context = files.find((f) => f.text.includes(': DbContext'))?.text ?? '';
    expect(context).toContain('HasIndex(e => e.Email).IsUnique()');
  });

  it('en standardværdi der kan skrives bliver HasDefaultValue', () => {
    const { files } = gen('er', 'csharp-efcore').generate(doc, { namespace: '' });
    expect(files.find((f) => f.text.includes(': DbContext'))?.text).toContain('HasDefaultValue(1)');
  });

  it('relationsnavne og kommentarer bevares ikke, og det siges', () => {
    const d = fromSql(
      `CREATE TABLE a (id INT PRIMARY KEY); CREATE TABLE b (id INT PRIMARY KEY, a_id INT NOT NULL REFERENCES a(id));`,
    ).document;
    const edited = {
      ...d,
      edges: d.edges.map((e) => ({ ...e, data: { ...e.data, label: 'owns' } })),
    };
    const { warnings } = gen('er', 'csharp-efcore').generate(edited, { namespace: '' });
    expect(warnings.some((w) => w.includes('owns'))).toBe(true);
  });
});
