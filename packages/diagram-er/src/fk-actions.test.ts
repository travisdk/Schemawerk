// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { attributesOf } from './entity';
import { foreignKeyChoices, foreignKeyGroupLabel, setForeignKey } from './fk-actions';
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

const node = (doc: DiagramDocument, id: string) => {
  const found = doc.nodes.find((n) => n.id === id);
  if (!found) throw new Error(`mangler ${id}`);
  return found;
};

describe('fremmednøglens menu', () => {
  it('viser hvilken kolonne der er koblet til hvilken nøgle', () => {
    expect(foreignKeyGroupLabel(ctxOf(withNote(), 'r1'))).toContain(
      'orders.customer_id → customer.id',
    );
  });

  it('tilbyder kolonnerne i mange-tabellen og «Ingen», med flueben ved den valgte', () => {
    const ctx = ctxOf(withNote(), 'r1');
    const choices = foreignKeyChoices(ctx);
    expect(choices.map((c) => c.label)).toEqual(['id', 'customer_id', 'note', 'None']);
    expect(choices.filter((c) => c.checked?.(ctx)).map((c) => c.label)).toEqual(['customer_id']);
  });

  it('et valg flytter koblingen og kan fortrydes', () => {
    const doc = withNote();
    const command = setForeignKey(doc, 'r1', 'note') ?? never();
    const result = command.apply(doc);
    const attrs = attributesOf(node(result.doc, 'o'));
    expect(attrs.find((a) => a.name === 'customer_id')).toMatchObject({ relation: null });
    expect(attrs.find((a) => a.name === 'note')).toMatchObject({ fk: true, relation: 'r1' });
    expectDrawn(result.doc, 'r1');
    const undone = result.inverse.apply(result.doc).doc;
    expect(attributesOf(node(undone, 'o')).find((a) => a.name === 'customer_id')).toMatchObject({
      relation: 'r1',
    });
    expectDrawn(undone, 'r1');
  });

  it('«Ingen» gemmes i filen, så navnet ikke kobler igen', () => {
    const doc = withNote();
    const after = (setForeignKey(doc, 'r1', null) ?? never()).apply(doc).doc;
    expect(after.edges.find((e) => e.id === 'r1')?.data.foreignKey).toBe('none');
    const ctx = ctxOf(after, 'r1');
    expect(foreignKeyGroupLabel(ctx)).toBe('No foreign key');
    expect(
      foreignKeyChoices(ctx)
        .find((c) => c.label === 'None')
        ?.checked?.(ctx),
    ).toBe(true);
    expectDrawn(after, 'r1');
  });
});

/** Kanten i layoutet peger på de samme entiteter som i dokumentet (ellers tegnes den ikke). */
function expectDrawn(doc: DiagramDocument, edgeId: string) {
  const own = doc.edges.find((e) => e.id === edgeId);
  const laid = erType.layout(doc).edges.get(edgeId);
  expect([laid?.source, laid?.target]).toEqual([own?.source, own?.target]);
}

function never(): never {
  throw new Error('ingen kommando');
}
