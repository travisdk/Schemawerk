// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { attributeJson, attributesOf, emptyAttribute } from './entity';
import { connectEntities } from './relations';

const attr = (name: string, pk = false) => attributeJson({ ...emptyAttribute(name, 'int'), pk });

function twoTables(): DiagramDocument {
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
        data: { x: 300, y: 0, attributes: [attr('id', true), attr('customerId')] },
      },
    ],
  };
}

function missing(): never {
  throw new Error('mangler orders');
}

describe('tegning af en relation kobler FK-kolonnen', () => {
  it('kobler customerId til relationen og Customer(id) med det samme', () => {
    const doc = twoTables();
    const made = connectEntities(doc, 'c', 'o', 'er.non-identifying');
    if (!made) throw new Error('ingen relation');
    const after = made.command.apply(doc).doc;
    const column = attributesOf(after.nodes.find((n) => n.id === 'o') ?? missing()).find(
      (a) => a.name === 'customerId',
    );
    expect(column).toMatchObject({ fk: true, relation: made.edgeId, references: 'id' });
  });
});
