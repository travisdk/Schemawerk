// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  parseDocument,
  serializeDocument,
  type CodeImportOptions,
  type DiagramDocument,
  type SourceFile,
} from '@schemawerk/core';
import { measureNode, setClassText } from '@schemawerk/diagram-uml-class';
import { describe, expect, it } from 'vitest';
import { createCodeImportService } from '../service';
import { nodeWasm } from '../test-utils';

const service = createCodeImportService(nodeWasm);
const options: CodeImportOptions = {
  languages: ['csharp'],
  includePrivate: false,
  target: 'class',
};

const files = (...classes: string[]): SourceFile[] => [
  { path: 'Shop.Domain/Model.cs', text: `namespace Shop.Domain;\n${classes.join('\n')}` },
];

const CUSTOMER = 'public class Customer { public int Id {get;set;} public string Name {get;set;} }';
const ORDER = (members: string) => `public class Order { ${members} }`;
const BASE =
  'public int Id {get;set;} public Customer Buyer {get;set;} public string Note {get;set;} public int Total {get;set;}';
const V1 = files(CUSTOMER, ORDER(BASE));

const imported = async (source = V1, extra: Partial<CodeImportOptions> = {}) =>
  (await service.import(source, { ...options, ...extra })).document;
const update = (doc: DiagramDocument, source: SourceFile[]) => service.update(doc, source, options);

const node = (doc: DiagramDocument, name: string) => {
  const found = doc.nodes.find((n) => n.text === name);
  if (!found) throw new Error(`No class ${name}`);
  return found;
};
const attributes = (doc: DiagramDocument, name: string) =>
  node(doc, name).data.attributes as unknown as string[];
const patch = (doc: DiagramDocument, name: string, data: object): DiagramDocument => ({
  ...doc,
  nodes: doc.nodes.map((n) => (n.text === name ? { ...n, data: { ...n.data, ...data } } : n)),
});
const lines = (changes: readonly { kind: string; element: string; name: string }[]) =>
  changes.map((c) => `${c.kind} ${c.element} ${c.name}`).sort();

function overlaps(doc: DiagramDocument, name: string): string[] {
  const box = (n: DiagramDocument['nodes'][number]) => ({
    x: n.data.x as number,
    y: n.data.y as number,
    ...measureNode(n),
  });
  const a = box(node(doc, name));
  return doc.nodes
    .filter((n) => n.text !== name)
    .filter((n) => {
      const b = box(n);
      const apart =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      return !apart;
    })
    .map((n) => n.text);
}

describe('opdatering af klassediagrammer', () => {
  it('uden kodeændringer sker der ingenting, heller ikke efter gem og åbn', async () => {
    const current = await imported();
    const reopened = parseDocument(serializeDocument(current));
    if (!reopened.ok) throw new Error('not reopened');
    for (const doc of [current, reopened.document]) {
      const result = await update(doc, V1);
      expect(result.changes).toEqual([]);
      expect(result.document).toEqual(doc);
    }
  });

  it('bevarer placering, farver, noter og det der er tegnet i hånden', async () => {
    const start = patch(await imported(), 'Order', { x: 900, y: 700 });
    const order = node(start, 'Order');
    const note = { id: 'note', type: 'uml.note', text: 'Husk moms', data: { x: 1200, y: 700 } };
    const drawn = { id: 'idea', type: order.type, text: 'Idea', data: { x: 0, y: 900 } };
    const link = { id: 'link', type: 'uml.note-link', source: 'note', target: order.id, data: {} };
    const current: DiagramDocument = {
      ...patch(start, 'Order', { attributes: [...attributes(start, 'Order'), '+ Sketch: int'] }),
      styles: { [order.id]: { color: 'red' } },
    };
    const withExtra = {
      ...current,
      nodes: [...current.nodes, note, drawn],
      edges: [...current.edges, link],
    };
    const next = files(
      CUSTOMER,
      ORDER(`public int Id {get;set;} public Customer Buyer {get;set;}
        public long Total {get;set;} public string Code {get;set;}`),
    );
    const { document, changes } = await update(withExtra, next);
    expect(lines(changes)).toEqual([
      'added member Order.Code',
      'changed member Order.Total',
      'removed member Order.Note',
    ]);
    expect(changes.find((c) => c.kind === 'changed')?.detail).toBe('+ Total: int → + Total: long');
    const after = node(document, 'Order');
    expect([after.id, after.data.x, after.data.y]).toEqual([order.id, 900, 700]);
    expect(attributes(document, 'Order')).toEqual([
      '+ Id: int',
      '+ Total: long',
      '+ Code: string',
      '+ Sketch: int',
    ]);
    expect(document.styles).toEqual(withExtra.styles);
    expect(document.nodes).toEqual(expect.arrayContaining([note, drawn]));
    expect(document.edges).toEqual(expect.arrayContaining([link, ...current.edges]));
  });

  it('en omdøbt klasse beholder id, plads og farve', async () => {
    const start = patch(await imported(), 'Order', { x: 640, y: 480 });
    const order = node(start, 'Order');
    const next = files(CUSTOMER, ORDER(BASE).replace('class Order', 'class Purchase'));
    const { document, changes } = await update(start, next);
    expect(lines(changes)).toEqual(['renamed class Purchase']);
    const renamed = node(document, 'Purchase');
    expect([renamed.id, renamed.data.x, renamed.data.y]).toEqual([order.id, 640, 480]);
    expect(document.edges.map((e) => e.id)).toEqual(start.edges.map((e) => e.id));
  });

  it('en klasse der flytter navnerum, er den samme', async () => {
    const current = await imported();
    const moved = files(CUSTOMER, ORDER(BASE)).map((f) => ({
      ...f,
      text: f.text.replace('namespace Shop.Domain;', 'namespace Shop.Domain.Model;'),
    }));
    const { document, changes } = await update(current, moved);
    expect(changes).toEqual([]);
    expect(document.nodes.map((n) => n.id)).toEqual(current.nodes.map((n) => n.id));
  });

  it('nye klasser lægges ved det de har relation til, uden overlap', async () => {
    const current = await imported();
    const next = files(
      CUSTOMER,
      ORDER(`${BASE} public List<OrderLine> Lines {get;set;}`),
      'public class OrderLine { public int Quantity {get;set;} }',
      'public class Coupon { public string Code {get;set;} }',
    );
    const { document, changes } = await update(current, next);
    expect(lines(changes)).toEqual([
      'added class Coupon',
      'added class OrderLine',
      'added relation Order → OrderLine',
    ]);
    for (const n of current.nodes) expect(node(document, n.text).data.x).toBe(n.data.x);
    expect(overlaps(document, 'OrderLine')).toEqual([]);
    expect(overlaps(document, 'Coupon')).toEqual([]);
    const [order, line] = [node(document, 'Order'), node(document, 'OrderLine')];
    expect(line.data.y as number).toBeGreaterThan(order.data.y as number);
  });

  it('fjerner klasser og relationer koden har fjernet', async () => {
    const { document, changes } = await update(
      await imported(),
      files(
        ORDER('public int Id {get;set;} public string Note {get;set;} public int Total {get;set;}'),
      ),
    );
    expect(lines(changes)).toEqual(['removed class Customer', 'removed relation Order → Customer']);
    expect(document.edges).toEqual([]);
  });

  it('fjerner intet når en fil har syntaksfejl', async () => {
    const broken = files(ORDER('public int Id {get;set;} public string ('));
    const { document, changes, warnings } = await update(await imported(), broken);
    expect(changes.filter((c) => c.kind === 'removed')).toEqual([]);
    expect(document.nodes).toHaveLength(2);
    expect(warnings.join(' ')).toContain('nothing was removed');
  });

  it('husker fokus og indfoldning fra importen', async () => {
    const source = (extra: string) =>
      files(
        'public abstract class Entity { public int Id {get;set;} }',
        `public class Customer : Entity { public string Name {get;set;} ${extra} }`,
        'public class CustomerValidator { public void Check() {} }',
      );
    const current = await imported(source(''), { foldInherited: true });
    expect(current.nodes.map((n) => n.text)).toEqual(['Customer']);
    const { document, changes } = await update(current, source('public int Age {get;set;}'));
    expect(lines(changes)).toEqual(['added member Customer.Age']);
    expect(attributes(document, 'Customer')).toContain('+ Id: int');
  });

  it('beholder egne relationstekster og en association gjort til komposition', async () => {
    const current = await imported();
    const edited = {
      ...current,
      edges: current.edges.map((e) => ({
        ...e,
        type: 'uml.composition',
        data: { ...e.data, label: 'bestilt af' },
      })),
    };
    const { document, changes } = await update(edited, V1);
    expect(changes).toEqual([]);
    expect(document.edges).toEqual(edited.edges);
  });

  it('et ældre diagram uden mærker matches på navn; resten regnes som tegnet i hånden', async () => {
    const current = await imported();
    const old: DiagramDocument = {
      ...current,
      nodes: current.nodes.map((n) => {
        const { code: _code, ...data } = n.data;
        return { ...n, data };
      }),
      edges: current.edges.map((e) => ({ ...e, data: { label: 'Buyer', targetLabel: '1' } })),
    };
    const { document, changes } = await update(
      old,
      files(CUSTOMER, ORDER('public int Id {get;set;} public Customer Buyer {get;set;}')),
    );
    expect(changes).toEqual([]);
    expect(attributes(document, 'Order')).toEqual(attributes(old, 'Order'));
    expect(node(document, 'Order').data.code).toBeDefined();
  });

  it('mærket overlever redigering af en klasse', async () => {
    const current = await imported();
    const order = node(current, 'Order');
    const command = setClassText(current, order.id, 'Order\n--\n+ Mine: int');
    const edited = command?.apply(current).doc ?? current;
    expect(node(edited, 'Order').data.code).toEqual(order.data.code);
  });

  it('virker for TypeScript', async () => {
    const source = (member: string): SourceFile[] => [
      {
        path: 'shop/src/domain/order.ts',
        text: `export class Customer { id: number; name: string; }
export class Order { id: number; buyer: Customer; ${member} }`,
      },
    ];
    const typescript = { ...options, languages: ['typescript' as const] };
    const current = (await service.import(source('total: number;'), typescript)).document;
    expect((await service.update(current, source('total: number;'), options)).changes).toEqual([]);
    const { document, changes } = await service.update(
      current,
      source('total: number; note?: string;'),
      options,
    );
    expect(lines(changes)).toEqual(['added member Order.note']);
    expect(node(document, 'Order').data.x).toBe(node(current, 'Order').data.x);
  });
});
