// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { generateEfCore } from './gen-efcore';

const col = (name: string, type: string, extra: Record<string, unknown> = {}) => ({
  name,
  type,
  nullable: true,
  pk: false,
  fk: false,
  unique: false,
  relation: null,
  references: null,
  ...extra,
});

/** Brugerens forløb: Customer og Order, og en relation tegnet fra Customer til Order. */
function userDoc(
  edgeData: Record<string, unknown> = {},
  ordersLink: string | null = null,
): DiagramDocument {
  return createDocument({
    id: 'd',
    diagramType: 'er',
    title: 'Shop',
    now: '2026-01-01T00:00:00Z',
    nodes: [
      {
        id: 'c',
        type: 'er.entity',
        text: 'Customer',
        data: {
          x: 0,
          y: 0,
          attributes: [
            col('id', 'int', { pk: true, nullable: false }),
            col('name', 'string', { nullable: false }),
          ],
        },
      },
      {
        id: 'o',
        type: 'er.entity',
        text: 'Order',
        data: {
          x: 300,
          y: 0,
          attributes: [
            col('id', 'int', { pk: true, nullable: false }),
            col('customer_id', 'int', {
              fk: true,
              nullable: false,
              relation: ordersLink,
              references: ordersLink ? 'id' : null,
            }),
            col('date', 'date'),
          ],
        },
      },
    ],
    edges: [
      {
        id: 'e1',
        type: 'er.non-identifying',
        source: 'c',
        target: 'o',
        data: { sourceCardinality: 'one', targetCardinality: 'zero-or-more', ...edgeData },
      },
    ],
  });
}

const file = (doc: DiagramDocument, name: string) => {
  const result = generateEfCore(doc, { namespace: '', fileName: null });
  return {
    text: result.files.find((f) => f.path.endsWith(`${name}.cs`))?.text ?? '',
    warnings: result.warnings,
  };
};

describe('EF Core-eksport af Customer → Order', () => {
  it.each([
    ['uden kobling i filen (navnet afgør)', userDoc()],
    ['med koblet kolonne', userDoc({}, 'e1')],
  ])('giver navigationer i begge ender %s', (_name, doc) => {
    const order = file(doc, 'Order');
    const customer = file(doc, 'Customer');
    expect(order.text).toContain('public int CustomerId');
    expect(order.text).toContain('public Customer Customer { get; set; } = null!;');
    expect(customer.text).toContain('public ICollection<Order> Orders { get; set; }');
    expect(order.warnings.join('\n')).not.toContain('no foreign key');
  });

  it('«Ingen» giver advarslen og ingen halve navigationer', () => {
    const doc = userDoc({ foreignKey: 'none' });
    const customer = file(doc, 'Customer');
    expect(customer.text).not.toContain('ICollection<Order>');
    expect(customer.warnings.join('\n')).toMatch(/no foreign key/i);
  });
});
