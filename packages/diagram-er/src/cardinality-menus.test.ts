// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { setLocale, type DiagramDocument, type EditorContext } from '@schemawerk/core';
import { erActions } from './actions';
import { connectEntities } from './relations';
import { fromSql } from './sql/import';
import { ENTITY_NODE } from './constants';

const doc = (): DiagramDocument =>
  fromSql(
    'CREATE TABLE customer (id INT PRIMARY KEY);\nCREATE TABLE orders (id INT PRIMARY KEY, customer_id INT REFERENCES customer(id));',
  ).document;

const entityId = (d: DiagramDocument, name: string) =>
  d.nodes.find((n) => n.type === ENTITY_NODE && n.text === name)?.id ?? '';

function withRelation(d: DiagramDocument) {
  const edge = d.edges[0];
  if (!edge) throw new Error('ingen relation');
  return {
    edge,
    ctx: {
      doc: d,
      layout: { nodes: new Map(), edges: new Map(), bounds: { x: 0, y: 0, width: 0, height: 0 } },
      selection: edge.id,
    } as unknown as EditorContext,
  };
}

const action = (id: string) => {
  const found = erActions.find((a) => a.id === id);
  if (!found) throw new Error(`mangler ${id}`);
  return found;
};

describe('kardinalitetsmenuerne', () => {
  it('hedder efter entiteterne, dansk og engelsk', () => {
    const d = doc();
    const { ctx, edge } = withRelation(d);
    const from = d.nodes.find((n) => n.id === edge.source)?.text ?? '';
    const to = d.nodes.find((n) => n.id === edge.target)?.text ?? '';
    setLocale('da');
    expect(action('cardinality-source-one').groupLabel?.(ctx)).toBe(`Ved ${from}`);
    expect(action('cardinality-target-one').groupLabel?.(ctx)).toBe(`Ved ${to}`);
    setLocale('en');
    expect(action('cardinality-source-one').groupLabel?.(ctx)).toBe(`At ${from}`);
    expect(action('cardinality-target-one').groupLabel?.(ctx)).toBe(`At ${to}`);
    setLocale('en');
  });

  it('uden valgt relation hedder menuerne det generelle', () => {
    const ctx = {
      doc: doc(),
      layout: { nodes: new Map(), edges: new Map(), bounds: { x: 0, y: 0, width: 0, height: 0 } },
      selection: null,
    } as unknown as EditorContext;
    setLocale('da');
    expect(action('cardinality-source-one').groupLabel?.(ctx)).toBe('Kardinalitet ved start');
    setLocale('en');
  });
});

describe('standardkardinaliteten', () => {
  it('fra primærnøglen til fremmednøglen er præcis én ved PK og nul eller mange ved FK', () => {
    const d = doc();
    const result = connectEntities(
      d,
      entityId(d, 'customer'),
      entityId(d, 'orders'),
      'er.non-identifying',
    );
    const edge = d.edges.find((e) => e.id === result?.edgeId);
    expect(result).not.toBeNull();
    const applied = result?.command.apply(d).doc ?? d;
    const created = applied.edges.find((e) => e.id === result?.edgeId) ?? edge;
    expect(created?.data.sourceCardinality).toBe('one');
    expect(created?.data.targetCardinality).toBe('zero-or-more');
  });
});
