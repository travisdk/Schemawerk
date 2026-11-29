// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  composite,
  CommandError,
  insertEdge,
  insertNode,
  removeEdge,
  removeNode,
  setMetadata,
  setEdgeData,
  setEdgeType,
  setNodeData,
  setNodeText,
  setStyle,
} from './commands';
import { createDocument, type DiagramDocument, type DiagramNode } from './model';

const node = (id: string, text = id): DiagramNode => ({ id, type: 't', text, data: {} });

function baseDoc(): DiagramDocument {
  return createDocument({
    id: 'doc',
    diagramType: 'test',
    title: 'Test',
    now: '2026-01-01T00:00:00.000Z',
    nodes: [node('a'), node('b'), node('c')],
    edges: [{ id: 'e1', type: 'x', source: 'a', target: 'b', data: {} }],
  });
}

describe('primitive kommandoer', () => {
  it('insertNode indsætter på indeks og inversen fjerner igen', () => {
    const doc = baseDoc();
    const { doc: next, inverse } = insertNode(node('z'), 1).apply(doc);
    expect(next.nodes.map((n) => n.id)).toEqual(['a', 'z', 'b', 'c']);
    expect(inverse.apply(next).doc).toEqual(doc);
  });

  it('removeNode genindsætter på samme plads ved undo', () => {
    const doc = baseDoc();
    const { doc: next, inverse } = removeNode('b').apply(doc);
    expect(next.nodes.map((n) => n.id)).toEqual(['a', 'c']);
    expect(inverse.apply(next).doc).toEqual(doc);
  });

  it('afviser dublet-id og ukendte noder', () => {
    const doc = baseDoc();
    expect(() => insertNode(node('a')).apply(doc)).toThrow(CommandError);
    expect(() => removeNode('nope').apply(doc)).toThrow(CommandError);
    expect(() =>
      insertEdge({ id: 'e9', type: 'x', source: 'a', target: 'nope', data: {} }).apply(doc),
    ).toThrow(CommandError);
  });

  it('insertEdge og removeEdge er hinandens inverse', () => {
    const doc = baseDoc();
    const add = insertEdge({ id: 'e2', type: 'x', source: 'a', target: 'c', data: {} }, 0);
    const { doc: added, inverse } = add.apply(doc);
    expect(added.edges.map((e) => e.id)).toEqual(['e2', 'e1']);
    expect(inverse.apply(added).doc).toEqual(doc);
    const { doc: removed, inverse: back } = removeEdge('e1').apply(doc);
    expect(removed.edges).toHaveLength(0);
    expect(back.apply(removed).doc).toEqual(doc);
  });

  it('setNodeText og setNodeData kan fortrydes, også når feltet ikke fandtes', () => {
    const doc = baseDoc();
    const t = setNodeText('a', 'Hej').apply(doc);
    expect(t.doc.nodes[0]?.text).toBe('Hej');
    expect(t.inverse.apply(t.doc).doc).toEqual(doc);
    const d = setNodeData('a', 'collapsed', true).apply(doc);
    expect(d.doc.nodes[0]?.data).toEqual({ collapsed: true });
    const undone = d.inverse.apply(d.doc).doc;
    expect(undone.nodes[0]?.data).toEqual({});
    expect('collapsed' in (undone.nodes[0]?.data ?? {})).toBe(false);
  });

  it('setEdgeType og setEdgeData ændrer kanten og kan fortrydes', () => {
    const doc = baseDoc();
    const t = setEdgeType('e1', 'y').apply(doc);
    expect(t.doc.edges[0]?.type).toBe('y');
    expect(t.inverse.apply(t.doc).doc).toEqual(doc);
    const d = setEdgeData('e1', 'label', '1..*').apply(doc);
    expect(d.doc.edges[0]?.data).toEqual({ label: '1..*' });
    expect(d.inverse.apply(d.doc).doc).toEqual(doc);
    const removed = setEdgeData('e1', 'label', undefined).apply(d.doc);
    expect(removed.doc.edges[0]?.data).toEqual({});
    expect(() => setEdgeType('nope', 'x').apply(doc)).toThrow(CommandError);
  });

  it('setStyle og setMetadata gendanner forrige værdi', () => {
    const doc = baseDoc();
    const s = setStyle('a', { color: 'teal' }).apply(doc);
    expect(s.doc.styles).toEqual({ a: { color: 'teal' } });
    expect(s.inverse.apply(s.doc).doc).toEqual(doc);
    const m = setMetadata({ title: 'Ny' }).apply(doc);
    expect(m.doc.metadata.title).toBe('Ny');
    expect(m.inverse.apply(m.doc).doc).toEqual(doc);
  });

  it('dokumentet muteres aldrig', () => {
    const doc = baseDoc();
    const snapshot = JSON.stringify(doc);
    removeNode('a').apply(doc);
    setNodeText('b', 'x').apply(doc);
    setStyle('c', { color: 'x' }).apply(doc);
    expect(JSON.stringify(doc)).toBe(snapshot);
  });
});

describe('composite', () => {
  it('anvender i rækkefølge og fortryder i omvendt rækkefølge', () => {
    const doc = baseDoc();
    const cmd = composite('Flere', [
      removeEdge('e1'),
      removeNode('b'),
      removeNode('a'),
      insertNode(node('q'), 0),
    ]);
    const { doc: next, inverse } = cmd.apply(doc);
    expect(next.nodes.map((n) => n.id)).toEqual(['q', 'c']);
    expect(next.edges).toHaveLength(0);
    const back = inverse.apply(next);
    expect(back.doc).toEqual(doc);
    // Inversens inverse er "gentag".
    expect(back.inverse.apply(back.doc).doc).toEqual(next);
  });

  it('en fejlende delkommando efterlader det oprindelige dokument uændret', () => {
    const doc = baseDoc();
    const cmd = composite('Fejl', [removeNode('a'), removeNode('nope')]);
    expect(() => cmd.apply(doc)).toThrow(CommandError);
    expect(doc.nodes).toHaveLength(3);
  });
});
