// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { attributeJson, emptyAttribute } from './entity';
import { documentToModel } from './model';

const attr = (name: string, pk = false) => attributeJson({ ...emptyAttribute(name, 'int'), pk });

/** Customer(id) og Order(id, customer_id) tegnet med en relation, men uden at FK-kolonnen er koblet. */
function unlinkedDoc(): DiagramDocument {
  return {
    ...createDocument({ id: 'd', diagramType: 'er', title: 'shop', now: '2026-01-01T00:00:00Z' }),
    nodes: [
      {
        id: 'c',
        type: 'er.entity',
        text: 'Customer',
        data: { x: 0, y: 0, attributes: [attr('id', true)] },
      },
      {
        id: 'o',
        type: 'er.entity',
        text: 'Order',
        data: { x: 300, y: 0, attributes: [attr('id', true), attr('customer_id')] },
      },
    ],
    edges: [
      {
        id: 'e',
        type: 'er.non-identifying',
        source: 'c',
        target: 'o',
        data: { sourceCardinality: 'one', targetCardinality: 'zero-or-more' },
      },
    ],
  };
}

describe('eksport af ældre filer uden koblet fremmednøgle', () => {
  it('finder FK-kolonnen ud fra navnet og sætter den på mange-siden', () => {
    const [relation] = documentToModel(unlinkedDoc()).relations;
    expect(relation?.foreignKey).toEqual({
      side: 'target',
      columns: ['customer_id'],
      references: ['id'],
    });
  });
});
