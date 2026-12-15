// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { importResult, type DiagramDocument, type ImportResult } from '@schemawerk/core';
import { addEntity } from './commands';
import { connectEntities } from './relations';
import { ENTITY_NODE, IDENTIFYING, NON_IDENTIFYING } from './constants';
import { attributesOf, emptyAttribute, type Attribute } from './entity';
import { cardinalitiesOf } from './layout';
import { createErType } from './type';

/** Testhjælpere: typen uden komponenter og et lille dokument med faste id'er. */
export const erType = createErType({});

export const attr = (name: string, type: string, extra: Partial<Attribute> = {}): Attribute => ({
  ...emptyAttribute(name, type),
  ...extra,
});

export const docOf = (value: DiagramDocument | ImportResult) => importResult(value).document;

const pk = { pk: true, nullable: false };
const nn = { nullable: false };

/** Kunde 1 — * ordre (ikke-identificerende), ordre 1 — 1..* ordrelinje (identificerende). */
const SHOP: readonly [string, string, Attribute[]][] = [
  [
    'c',
    'customer',
    [
      attr('id', 'INT', pk),
      attr('email', 'VARCHAR(255)', { unique: true, ...nn }),
      attr('note', 'TEXT', { default: "''", comment: 'free text' }),
    ],
  ],
  [
    'o',
    'orders',
    [
      attr('id', 'INT', pk),
      attr('customer_id', 'INT', { fk: true, ...nn, relation: 'r1', references: 'id' }),
    ],
  ],
  [
    'l',
    'order_line',
    [
      attr('order_id', 'INT', { ...pk, fk: true, relation: 'r2', references: 'id' }),
      attr('line_no', 'INT', pk),
      attr('qty', 'INT', { ...nn, default: '1' }),
    ],
  ],
];

export function shopDoc(): DiagramDocument {
  const empty = erType.createEmptyDocument({
    id: 'doc',
    title: 'Shop',
    now: '2026-01-01T00:00:00.000Z',
  });
  let doc: DiagramDocument = { ...empty, nodes: [], edges: [] };
  SHOP.forEach(([id, name, attributes], i) => {
    doc = addEntity(doc, {
      id,
      at: { x: i * 300, y: 0 },
      exact: true,
      spec: { name, attributes },
    }).command.apply(doc).doc;
  });
  const link = (
    s: string,
    t: string,
    kind: string,
    options: Parameters<typeof connectEntities>[4],
  ) => (doc = connectEntities(doc, s, t, kind, options)?.command.apply(doc).doc ?? doc);
  link('o', 'c', NON_IDENTIFYING, {
    id: 'r1',
    label: 'places',
    sourceCardinality: 'zero-or-more',
    targetCardinality: 'one',
  });
  link('l', 'o', IDENTIFYING, {
    id: 'r2',
    sourceCardinality: 'one-or-more',
    targetCardinality: 'one',
  });
  return doc;
}

export const entity = (doc: DiagramDocument, name: string) =>
  doc.nodes.find((n) => n.type === ENTITY_NODE && n.text === name);

/**
 * Det et tekstformat kan bære, som en sammenlignelig værdi (til tests af
 * rundture): entiteter med de valgte attributfelter og relationer med navne,
 * kardinaliteter, type, tekst og koblede fremmednøgler.
 */
export function comparable(
  doc: DiagramDocument,
  fields: readonly (keyof Attribute)[],
  relation: { readonly cardinalities?: boolean; readonly label?: boolean } = {},
) {
  const nameOf = new Map(doc.nodes.map((n) => [n.id, n.text]));
  return {
    entities: doc.nodes.map((n) => ({
      name: n.text,
      attributes: attributesOf(n).map((a) =>
        Object.fromEntries(fields.map((f) => [f, f === 'relation' ? linked(doc, a) : a[f]])),
      ),
    })),
    relations: doc.edges.map((e) => ({
      ends: [nameOf.get(e.source), nameOf.get(e.target)],
      type: e.type,
      ...(relation.cardinalities === false ? {} : { cardinalities: cardinalitiesOf(e) }),
      ...(relation.label === false ? {} : { label: e.data.label ?? '' }),
    })),
  };
}

/** Relationen en fremmednøgle er koblet til, som "kilde→mål" (id'er skifter ved import). */
function linked(doc: DiagramDocument, a: Attribute): string | null {
  const edge = doc.edges.find((e) => e.id === a.relation);
  const name = (id: string) => doc.nodes.find((n) => n.id === id)?.text;
  return edge ? `${name(edge.source)}→${name(edge.target)}` : null;
}
