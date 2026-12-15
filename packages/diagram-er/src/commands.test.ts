// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  applyEffect,
  createHistory,
  execute,
  redo,
  undo,
  type DiagramDocument,
} from '@schemawerk/core';
import { addEntity, deleteErElement, setEntityText } from './commands';
import { addForeignKeys, setCardinality, setRelationKind, setRelationLabel } from './relations';
import { IDENTIFYING } from './constants';
import { attributesOf } from './entity';
import { entity, erType, shopDoc } from './test-utils';

const apply = (
  doc: DiagramDocument,
  command: { apply(d: DiagramDocument): { doc: DiagramDocument } } | null,
) => (command ? command.apply(doc).doc : doc);

const names = (doc: DiagramDocument, entityName: string) =>
  attributesOf(entity(doc, entityName) ?? { id: '', type: '', text: '', data: {} }).map(
    (a) => a.name,
  );

describe('ER-kommandoer', () => {
  it('nyt dokument har én entitet med en primærnøgle', () => {
    const doc = erType.createEmptyDocument();
    expect(doc.nodes).toHaveLength(1);
    expect(attributesOf(doc.nodes[0] as never)[0]).toMatchObject({ name: 'id', pk: true });
  });

  it('entitetsnavne gøres unikke ved oprettelse og omdøbning', () => {
    let doc = shopDoc();
    doc = apply(doc, addEntity(doc, { at: { x: 0, y: 400 }, spec: { name: 'Customer' } }).command);
    expect(doc.nodes.map((n) => n.text)).toContain('Customer 2');
    doc = apply(doc, setEntityText(doc, 'o', 'customer\nid: int PK'));
    expect(entity(doc, 'customer 2') ?? entity(doc, 'Customer 2')).toBeDefined();
  });

  it('attributter redigeres som tekst; dubletter får et suffiks', () => {
    const doc = apply(
      shopDoc(),
      setEntityText(shopDoc(), 'c', 'customer\nid: INT PK\nname: text NN\nname: text'),
    );
    expect(names(doc, 'customer')).toEqual(['id', 'name', 'name_2']);
  });

  it('en omdøbt fremmednøgle beholder sin relation; en slettet fjerner relationen', () => {
    let doc = shopDoc();
    doc = apply(doc, setEntityText(doc, 'o', 'orders\nid: INT PK\nbuyer_id: INT FK NN'));
    expect(attributesOf(entity(doc, 'orders') as never)[1]).toMatchObject({
      name: 'buyer_id',
      relation: 'r1',
    });
    doc = apply(doc, setEntityText(doc, 'o', 'orders\nid: INT PK'));
    expect(doc.edges.map((e) => e.id)).toEqual(['r2']);
  });

  it('sletning af en relation bevarer fremmednøglen men fjerner koblingen; undo genskaber', () => {
    const doc = shopDoc();
    const command = deleteErElement(doc, 'r1');
    const after = apply(doc, command);
    expect(attributesOf(entity(after, 'orders') as never)[1]).toMatchObject({
      fk: true,
      relation: null,
    });
    const step = execute(doc, createHistory(), command ?? (undo as never));
    expect(undo(step.doc, step.history)?.doc).toEqual(doc);
  });

  it('sletning af en entitet fjerner dens relationer og andres koblinger til dem', () => {
    const after = apply(shopDoc(), deleteErElement(shopDoc(), 'o'));
    expect(after.edges).toEqual([]);
    expect(attributesOf(entity(after, 'order_line') as never)[0]).toMatchObject({
      relation: null,
      fk: true,
    });
  });

  it('kardinalitet, relationstype og tekst; ét undo-trin hver', () => {
    let doc = shopDoc();
    const history = createHistory();
    let step = execute(doc, history, setCardinality(doc, 'r1', 'target', 'zero-or-one') as never);
    doc = step.doc;
    expect(doc.edges[0]?.data.targetCardinality).toBe('zero-or-one');
    step = execute(doc, step.history, setRelationKind(doc, 'r1', IDENTIFYING) as never);
    step = execute(step.doc, step.history, setRelationLabel(step.doc, 'r1', 'buys') as never);
    expect(step.doc.edges[0]).toMatchObject({ type: IDENTIFYING, data: { label: 'buys' } });
    const back = undo(step.doc, step.history);
    expect(back?.doc.edges[0]?.data.label).toBe('places');
    expect(back && redo(back.doc, back.history)?.doc).toEqual(step.doc);
    expect(setCardinality(doc, 'r1', 'target', 'zero-or-one')).toBeNull();
  });

  it('fremmednøgler tilføjes for en relation og kobles til den', () => {
    let doc = shopDoc();
    doc = apply(doc, deleteErElement(doc, 'r1'));
    doc = apply(
      doc,
      erType.connect?.(
        { doc, layout: erType.layout(doc), selection: null },
        'c',
        'o',
        'er.non-identifying',
      )?.command ?? null,
    );
    const edge = doc.edges.find((e) => e.source === 'c') ?? never();
    doc = apply(doc, addForeignKeys(doc, edge.id));
    const fk = attributesOf(entity(doc, 'orders') as never).find((a) => a.relation === edge.id);
    expect(fk).toMatchObject({ name: 'customer_id_2', fk: true, references: 'id', type: 'INT' });
    expect(addForeignKeys(doc, edge.id)).toBeNull();
  });

  it('kopiér og indsæt: fremmednøgler følger kopierede relationer, ellers frakobles de', () => {
    const doc = shopDoc();
    const ctx = { doc, layout: erType.layout(doc), selection: null };
    const both = erType.copy?.(doc, ['o', 'c', 'r1']) ?? never();
    const pasted = applyEffect(ctx, erType.paste?.(ctx, both, { x: 40, y: 40 }) ?? null).doc;
    const copy = pasted.nodes.find((n) => n.text.startsWith('orders') && n.id !== 'o') ?? never();
    const link = attributesOf(copy).find((a) => a.fk)?.relation;
    expect(pasted.edges.some((e) => e.id === link && e.source === copy.id)).toBe(true);
    const alone = erType.copy?.(doc, ['o']) ?? never();
    const single = applyEffect(ctx, erType.paste?.(ctx, alone, { x: 40, y: 40 }) ?? null).doc;
    const copy2 = single.nodes.find((n) => n.text.startsWith('orders') && n.id !== 'o') ?? never();
    expect(attributesOf(copy2).find((a) => a.fk)?.relation).toBeNull();
  });

  it('flyt og slet mange er ét undo-trin', () => {
    const doc = shopDoc();
    const ctx = { doc, layout: erType.layout(doc), selection: null };
    const effect = erType.deleteElements?.(ctx, ['c', 'r2']) ?? never();
    const after = apply(doc, effect.command ?? null);
    expect(after.nodes.map((n) => n.id)).toEqual(['o', 'l']);
    expect(after.edges).toEqual([]);
    const moved = erType.moveElements?.(
      ctx,
      new Map([
        ['c', { x: 100, y: 100 }],
        ['o', { x: 400, y: 100 }],
      ]),
    );
    expect(apply(doc, moved?.command ?? null).nodes[0]?.data).toMatchObject({ x: 104, y: 104 });
  });
});

function never(): never {
  throw new Error('mangler');
}
