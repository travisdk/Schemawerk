// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import {
  attributeJson,
  attributesOf,
  emptyAttribute,
  modelToDocument,
  type Attribute,
  type ErModel,
} from '@schemawerk/diagram-er';
import { markDocument } from './mark';
import { mergeEr } from './merge-er';

const col = (name: string, over: Partial<Attribute> = {}): Attribute => ({
  ...emptyAttribute(name, 'int'),
  ...over,
});
const id = col('Id', { pk: true, nullable: false });

const model = (extra: Attribute[] = [], artist = 'Artist'): ErModel => ({
  title: 'T',
  entities: [
    { name: artist, attributes: [id, col('Name'), col('Country')] },
    { name: 'Booking', attributes: [id, col('ArtistId', { fk: true }), ...extra] },
  ],
  relations: [
    {
      source: 'Booking',
      target: artist,
      sourceCardinality: 'zero-or-more',
      targetCardinality: 'one',
      identifying: false,
      label: '',
      foreignKey: { side: 'source', columns: ['ArtistId'], references: ['Id'] },
    },
  ],
});

const fresh = (m: ErModel) => modelToDocument(m);
const imported = (m: ErModel) => markDocument(modelToDocument(m));
const table = (doc: DiagramDocument, name: string): DiagramNode => {
  const node = doc.nodes.find((n) => n.text === name);
  if (!node) throw new Error(`No table ${name}`);
  return node;
};
const names = (n: DiagramNode) => attributesOf(n).map((a) => a.name);
const patch = (doc: DiagramDocument, name: string, data: object): DiagramDocument => ({
  ...doc,
  nodes: doc.nodes.map((n) => (n.text === name ? { ...n, data: { ...n.data, ...data } } : n)),
});

describe('mergeEr', () => {
  it('changes nothing when the code is unchanged', () => {
    const current = imported(model());
    const { document, changes } = mergeEr(current, fresh(model()));
    expect(changes).toEqual([]);
    expect(document).toEqual(current);
  });

  it('keeps ids, position and style when a column is added', () => {
    const moved = patch(imported(model()), 'Booking', { x: 900, y: 700 });
    const booking = table(moved, 'Booking');
    const current = { ...moved, styles: { [booking.id]: { color: '#f00' } } };
    const { document, changes } = mergeEr(current, fresh(model([col('Fee')])));
    expect(changes).toEqual([{ kind: 'added', element: 'column', name: 'Booking.Fee' }]);
    const next = table(document, 'Booking');
    expect([next.id, next.data.x, next.data.y]).toEqual([booking.id, 900, 700]);
    expect(names(next)).toEqual(['Id', 'ArtistId', 'Fee']);
    expect(document.styles).toEqual(current.styles);
    expect(document.edges).toEqual(current.edges);
    expect(attributesOf(next)[1]?.relation).toBe(current.edges[0]?.id);
  });

  it('removes what the code removed but keeps what was drawn by hand', () => {
    const start = imported(model([col('Fee')]));
    const booking = table(start, 'Booking');
    const drawn = [...attributesOf(booking), col('Sketch')].map(attributeJson);
    const current = patch(start, 'Booking', { attributes: drawn });
    const manual = { id: 'n-manual', type: booking.type, text: 'Idea', data: { x: 0, y: 0 } };
    const { document, changes } = mergeEr(
      { ...current, nodes: [...current.nodes, manual] },
      fresh(model()),
    );
    expect(changes).toEqual([{ kind: 'removed', element: 'column', name: 'Booking.Fee' }]);
    expect(names(table(document, 'Booking'))).toEqual(['Id', 'ArtistId', 'Sketch']);
    expect(table(document, 'Idea')).toEqual(manual);
  });

  it('keeps the place of a renamed table', () => {
    const current = patch(imported(model()), 'Artist', { x: 500, y: 40 });
    const { document, changes } = mergeEr(current, fresh(model([], 'Performer')));
    expect(changes).toEqual([
      { kind: 'renamed', element: 'table', name: 'Performer', detail: 'was Artist' },
    ]);
    const next = table(document, 'Performer');
    expect([next.id, next.data.x]).toEqual([table(current, 'Artist').id, 500]);
    expect(document.edges).toEqual(current.edges);
  });

  it('adds a new table without moving the others', () => {
    const base = model();
    const bigger: ErModel = {
      ...base,
      entities: [...base.entities, { name: 'Venue', attributes: [id] }],
    };
    const current = imported(base);
    const { document, changes } = mergeEr(current, fresh(bigger));
    expect(changes).toEqual([{ kind: 'added', element: 'table', name: 'Venue' }]);
    expect(document.nodes.slice(0, 2)).toEqual(current.nodes);
    const venue = table(document, 'Venue');
    expect(current.nodes.every((n) => n.data.x !== venue.data.x || n.data.y !== venue.data.y)).toBe(
      true,
    );
  });

  it('removes nothing when the code was only partly read', () => {
    const current = imported(model([col('Fee')]));
    const partial: ErModel = { title: 'T', entities: [], relations: [] };
    const { document, changes } = mergeEr(current, fresh(partial), { keepRemoved: true });
    expect(changes).toEqual([]);
    expect(document).toEqual(current);
  });

  it('adopts a diagram imported before the marks', () => {
    const current = fresh(model());
    const { document, changes } = mergeEr(current, fresh(model([col('Fee')])));
    expect(changes).toEqual([{ kind: 'added', element: 'column', name: 'Booking.Fee' }]);
    expect(table(document, 'Artist').data.code).toBeDefined();
    expect(document.edges.map((e) => e.id)).toEqual(current.edges.map((e) => e.id));
  });
});
