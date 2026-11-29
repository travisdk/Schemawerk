// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { insertNode, setNodeText } from './commands';
import {
  amendLast,
  canRedo,
  canUndo,
  createHistory,
  discardLast,
  execute,
  redo,
  undo,
} from './history';
import { createDocument, type DiagramDocument } from './model';

function emptyDoc(): DiagramDocument {
  return createDocument({ id: 'd', diagramType: 't', title: 'T', now: '2026-01-01T00:00:00Z' });
}

const add = (id: string) => insertNode({ id, type: 't', text: id, data: {} });

describe('undo/redo', () => {
  it('fortryder og gentager en række kommandoer', () => {
    let doc = emptyDoc();
    let history = createHistory();
    for (const id of ['a', 'b', 'c']) {
      ({ doc, history } = execute(doc, history, add(id)));
    }
    expect(doc.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c']);

    let step = undo(doc, history);
    if (!step) throw new Error('forventede undo');
    ({ doc, history } = step);
    step = undo(doc, history);
    if (!step) throw new Error('forventede undo');
    ({ doc, history } = step);
    expect(doc.nodes.map((n) => n.id)).toEqual(['a']);
    expect(canRedo(history)).toBe(true);

    step = redo(doc, history);
    if (!step) throw new Error('forventede redo');
    ({ doc, history } = step);
    expect(doc.nodes.map((n) => n.id)).toEqual(['a', 'b']);
  });

  it('en ny kommando rydder redo-stakken', () => {
    let { doc, history } = execute(emptyDoc(), createHistory(), add('a'));
    const step = undo(doc, history);
    if (!step) throw new Error('forventede undo');
    ({ doc, history } = step);
    ({ doc, history } = execute(doc, history, add('b')));
    expect(canRedo(history)).toBe(false);
    expect(redo(doc, history)).toBeNull();
  });

  it('returnerer null når der intet er at fortryde', () => {
    const history = createHistory();
    expect(canUndo(history)).toBe(false);
    expect(undo(emptyDoc(), history)).toBeNull();
  });

  it('gemmer markering som metadata', () => {
    const { history } = execute(emptyDoc(), createHistory(), add('a'), {
      selectionBefore: null,
      selectionAfter: 'a',
    });
    expect(history.past[0]?.meta).toEqual({ selectionBefore: null, selectionAfter: 'a' });
  });

  it('amendLast slår to ændringer sammen til ét undo-trin', () => {
    let { doc, history } = execute(emptyDoc(), createHistory(), add('a'), {
      selectionBefore: null,
    });
    ({ doc, history } = amendLast(doc, history, setNodeText('a', 'Hej'), { selectionAfter: 'a' }));
    expect(history.past).toHaveLength(1);
    expect(doc.nodes[0]?.text).toBe('Hej');
    const step = undo(doc, history);
    expect(step?.doc.nodes).toHaveLength(0);
    expect(step?.entry.meta.selectionBefore).toBeNull();
    const again = step && redo(step.doc, step.history);
    expect(again?.doc.nodes[0]?.text).toBe('Hej');
  });

  it('discardLast fjerner trinnet uden at gøre det muligt at gentage', () => {
    let { doc, history } = execute(emptyDoc(), createHistory(), add('a'));
    ({ doc, history } = execute(doc, history, add('b')));
    const step = discardLast(doc, history);
    expect(step?.doc.nodes.map((n) => n.id)).toEqual(['a']);
    expect(step && canRedo(step.history)).toBe(false);
  });

  it('respekterer historikkens grænse', () => {
    let doc = emptyDoc();
    let history = createHistory(3);
    for (const id of ['a', 'b', 'c', 'd', 'e']) ({ doc, history } = execute(doc, history, add(id)));
    expect(history.past).toHaveLength(3);
  });
});
