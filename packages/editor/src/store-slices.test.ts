// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createRegistry, handleKey, setNodeData } from '@schemawerk/core';
import { createEditorStore } from './store';
import { listType } from './test-type';

const registry = createRegistry([listType]);

function make() {
  return createEditorStore({ registry });
}

describe('UI-delen af storen', () => {
  it('markering, beskeder, udsnit og relationstype ændrer ikke dokumentet', () => {
    const store = make();
    const before = store.getState().doc;
    const history = store.getState().history;
    store.getState().select(null);
    store.getState().selectMany(['first']);
    store.getState().toggleSelect('first');
    store.getState().notify('info', 'besked');
    store.getState().setViewport({ x: 0, y: 0, width: 10, height: 10 });
    store.getState().setConnectionKind('x');
    expect(store.getState().doc).toBe(before);
    expect(store.getState().history).toBe(history);
    expect(store.getState().notices).toHaveLength(1);
    expect(store.getState().viewport).toEqual({ x: 0, y: 0, width: 10, height: 10 });
  });

  it('markering af flere elementer og fjernelse igen', () => {
    const store = make();
    store.getState().selectMany(['a', 'b']);
    expect(store.getState().multi).toEqual(['a', 'b']);
    expect(store.getState().selection).toBe('b');
    store.getState().toggleSelect('b');
    expect(store.getState().multi).toEqual([]);
    expect(store.getState().selection).toBe('a');
  });

  it('markering ændres ikke under redigering', () => {
    const store = make();
    store.getState().startEdit('first');
    store.getState().select(null);
    expect(store.getState().selection).toBe('first');
    expect(store.getState().editing?.nodeId).toBe('first');
  });

  it('beskeder fjernes enkeltvis', () => {
    const store = make();
    store.getState().notify('info', 'en');
    store.getState().notify('error', 'to');
    const [first] = store.getState().notices;
    store.getState().dismissNotice(first?.id ?? -1);
    expect(store.getState().notices.map((n) => n.message)).toEqual(['to']);
  });

  it('en ny besked skubber de ældste ud, så højst fire vises', () => {
    const store = make();
    for (const m of ['1', '2', '3', '4', '5']) store.getState().notify('info', m);
    expect(store.getState().notices.map((n) => n.message)).toEqual(['2', '3', '4', '5']);
  });
});

describe('dokument-delen af storen', () => {
  it('en ændring går gennem en kommando, så den kan fortrydes', () => {
    const store = make();
    const before = store.getState().doc;
    const state = store.getState();
    const applied = state.dispatch({ command: setNodeData('first', 'note', 'x', 'Note') });
    expect(applied).toBe(true);
    expect(store.getState().doc).not.toBe(before);
    expect(store.getState().history.past.length).toBeGreaterThan(0);
    store.getState().undo();
    expect(store.getState().doc).toEqual(before);
  });

  it('en tom effekt ændrer intet', () => {
    const store = make();
    const before = store.getState();
    expect(store.getState().dispatch(null)).toBe(false);
    expect(store.getState().doc).toBe(before.doc);
    expect(store.getState().history).toBe(before.history);
  });

  it('loadDocument nulstiller historik og markering og øger loadCount', () => {
    const store = make();
    const state = store.getState();
    store.getState().dispatch(
      handleKey(state.type, state.context(), {
        key: 'Insert',
        shift: false,
        mod: false,
        alt: false,
      }),
    );
    const count = store.getState().loadCount;
    store.getState().loadDocument(store.getState().doc);
    expect(store.getState().loadCount).toBe(count + 1);
    expect(store.getState().history.past).toHaveLength(0);
    expect(store.getState().welcome).toBe(false);
  });

  it('showWelcome viser velkomsten uden at dokumentet er ugemt', () => {
    const store = make();
    store.getState().showWelcome();
    expect(store.getState().welcome).toBe(true);
    expect(store.getState().selection).toBeNull();
    expect(store.getState().savedDoc).toBe(store.getState().doc);
  });
});
