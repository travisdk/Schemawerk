// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  createDocument,
  createHistory,
  setNodeText,
  undo,
  type DiagramDocument,
} from '@schemawerk/core';
import { runCommand } from './run-command';

const start: DiagramDocument = {
  ...createDocument({ id: 'd', diagramType: 'test', title: 't' }),
  nodes: [{ id: 'a', type: 'box', text: '', data: {} }],
};

/** Skriver teksterne i rækkefølge, hver med sin nøgle. */
function type(steps: readonly (readonly [string, string | undefined])[]) {
  return steps.reduce(
    (state, [text, key]) => ({
      ...state,
      ...runCommand(state, setNodeText('a', text), 'a', key),
    }),
    { doc: start, history: createHistory(), selection: 'a', scope: null },
  );
}

describe('runCommand', () => {
  it('lægger trin med samme nøgle sammen til ét fortryd-trin', () => {
    const state = type([
      ['H', 'felt'],
      ['He', 'felt'],
      ['Hej', 'felt'],
    ]);
    expect(state.history.past).toHaveLength(1);
    expect(undo(state.doc, state.history)?.doc.nodes[0]?.text).toBe('');
  });

  it('holder felter og andre ændringer hver for sig', () => {
    const state = type([
      ['A', 'felt-1'],
      ['B', 'felt-2'],
      ['C', undefined],
      ['D', undefined],
      ['E', 'felt-2'],
    ]);
    expect(state.history.past).toHaveLength(5);
  });
});
