// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { ENTITY_STYLE, layoutErDiagram, relationData } from './layout';
import { shopDoc } from './test-utils';

const missing = (id: string): never => {
  throw new Error(`mangler ${id}`);
};

/** Øverste y for rækken med nummer `index` i en entitet, der står på `top`. */
const rowTop = (top: number, index: number) =>
  top + ENTITY_STYLE.headerHeight + index * ENTITY_STYLE.row;

describe('relationer går ud fra kolonnens række', () => {
  it('fremmednøglens ende ligger ved FK-rækken på retvinklede linjer', () => {
    const layout = layoutErDiagram(shopDoc(), { routing: 'orthogonal' } as never);
    const orders = layout.nodes.get('o');
    if (!orders) throw new Error('mangler orders');
    const g = relationData(layout.edges.get('r1') ?? missing('r1'));
    // orders: FK customer_id er række 1.
    const top = rowTop(orders.y, 1);
    expect(g.sourcePoint.y).toBeGreaterThanOrEqual(top);
    expect(g.sourcePoint.y).toBeLessThanOrEqual(top + ENTITY_STYLE.row);
  });

  it('kanten peger stadig på entiteterne, ikke på rækkens syntetiske id (ellers tegnes den ikke)', () => {
    const doc = shopDoc();
    const layout = layoutErDiagram(doc, { routing: 'orthogonal' } as never);
    for (const edge of doc.edges) {
      const laid = layout.edges.get(edge.id) ?? missing(edge.id);
      expect([laid.source, laid.target]).toEqual([edge.source, edge.target]);
    }
  });
});
