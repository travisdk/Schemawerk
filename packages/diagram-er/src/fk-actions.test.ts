// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { attributesOf } from './entity';
import { foreignKeyGroupLabel, moveForeignKey } from './fk-actions';
import { erType, shopDoc } from './test-utils';

const ctxOf = (doc: DiagramDocument, edgeId: string) => ({
  doc,
  layout: erType.layout(doc),
  selection: edgeId,
});

/** Relationen r1 (customer → orders) med FK-kolonnen customer_id, og en ekstra kolonne `note`. */
function withNote(): DiagramDocument {
  const doc = shopDoc();
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === 'o'
        ? {
            ...n,
            data: {
              ...n.data,
              attributes: [
                ...(n.data.attributes as object[]),
                {
                  name: 'note',
                  type: 'TEXT',
                  nullable: true,
                  pk: false,
                  fk: false,
                  unique: false,
                  relation: null,
                  references: null,
                },
              ],
            },
          }
        : n,
    ),
  } as DiagramDocument;
}

describe('fremmednøglens kobling i menuen', () => {
  it('viser hvilken kolonne der er koblet til hvilken nøgle', () => {
    const doc = withNote();
    expect(foreignKeyGroupLabel(ctxOf(doc, 'r1'))).toContain('orders.customer_id → customer.id');
  });

  it('flytter koblingen til næste kolonne og afkobler den gamle', () => {
    const doc = withNote();
    const command = moveForeignKey(doc, 'r1');
    if (!command) throw new Error('ingen kommando');
    const after = command.apply(doc).doc;
    const orders = after.nodes.find((n) => n.id === 'o');
    const attrs = attributesOf(orders ?? (never() as never));
    expect(attrs.find((a) => a.name === 'customer_id')).toMatchObject({
      fk: false,
      relation: null,
    });
    expect(attrs.find((a) => a.name === 'note')).toMatchObject({
      fk: true,
      relation: 'r1',
      references: 'id',
    });
  });
});

function never(): never {
  throw new Error('mangler orders');
}
