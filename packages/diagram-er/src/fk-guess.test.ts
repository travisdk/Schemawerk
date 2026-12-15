// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { attributeJson, emptyAttribute, type Attribute } from './entity';
import { guessForeignKey } from './fk-guess';

const entity = (id: string, text: string, attrs: Partial<Attribute>[]): DiagramNode => ({
  id,
  type: 'er.entity',
  text,
  data: {
    x: 0,
    y: 0,
    attributes: attrs.map((a) => attributeJson({ ...emptyAttribute('x', 'int'), ...a })),
  },
});

const customer = entity('c', 'Customer', [{ name: 'id', pk: true }]);

describe('guessForeignKey', () => {
  it.each(['customer_id', 'customerId', 'CustomerId', 'CUSTOMER_ID'])(
    'kobler %s til Customer(id)',
    (name) => {
      const order = entity('o', 'Order', [{ name: 'id', pk: true }, { name }]);
      expect(guessForeignKey(order, customer, 'r')).toEqual({
        columns: [name],
        references: ['id'],
      });
    },
  );

  it('finder ingen kolonne, når navnet ikke passer', () => {
    const order = entity('o', 'Order', [{ name: 'id', pk: true }, { name: 'client' }]);
    expect(guessForeignKey(order, customer, 'r')).toBeNull();
  });

  it('springer en kolonne over, der allerede hører til en anden relation', () => {
    const order = entity('o', 'Order', [{ name: 'customer_id', relation: 'other' }]);
    expect(guessForeignKey(order, customer, 'r')).toBeNull();
  });

  it('kan genbruge en kolonne, der allerede hører til relationen', () => {
    const order = entity('o', 'Order', [{ name: 'customer_id', relation: 'r' }]);
    expect(guessForeignKey(order, customer, 'r')?.columns).toEqual(['customer_id']);
  });
});
