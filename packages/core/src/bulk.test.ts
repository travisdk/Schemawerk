// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it, vi } from 'vitest';
import { deleteElements, edgesFirst, moveElements } from './bulk';
import { CommandError, patchNodes, removeEdge, removeNode, setNodeData } from './commands';
import type { EditorContext, LayoutResult, NodeLayout } from './diagram-type';
import { createHistory, execute, redo, undo } from './history';
import { createDocument, type DiagramDocument, type DiagramNode } from './model';

const node = (id: string, x: number): DiagramNode => ({
  id,
  type: 't',
  text: id,
  data: { x, y: 0 },
});

function baseDoc(): DiagramDocument {
  return createDocument({
    id: 'doc',
    diagramType: 'test',
    title: 'Test',
    now: '2026-01-01T00:00:00.000Z',
    nodes: [node('a', 0), node('b', 100), node('c', 200)],
    edges: [{ id: 'e1', type: 'x', source: 'a', target: 'b', data: {} }],
  });
}

function layoutOf(doc: DiagramDocument): LayoutResult {
  const nodes = new Map<string, NodeLayout>();
  for (const n of doc.nodes) {
    const x = typeof n.data.x === 'number' ? n.data.x : 0;
    nodes.set(n.id, { id: n.id, x, y: 0, width: 50, height: 20, data: {} });
  }
  return { nodes, edges: new Map(), bounds: { x: 0, y: 0, width: 300, height: 20 } };
}

const context = (doc: DiagramDocument): EditorContext => ({
  doc,
  layout: layoutOf(doc),
  selection: null,
});

const xOf = (doc: DiagramDocument, id: string) => doc.nodes.find((n) => n.id === id)?.data.x;

/** En type uden egne flyt/slet-kapabiliteter: kun moveNode og en Delete-tast. */
const plainType = {
  moveNode: (_ctx: EditorContext, id: string, to: { x: number }) => ({
    command: setNodeData(id, 'x', to.x),
    select: id,
  }),
  keyboard: [
    {
      key: 'Delete',
      description: 'Slet',
      run: (ctx: EditorContext) => {
        const id = ctx.selection;
        if (!id) return null;
        if (ctx.doc.edges.some((e) => e.id === id)) return { command: removeEdge(id) };
        const incident = ctx.doc.edges.filter((e) => e.source === id || e.target === id);
        return incident.length > 0
          ? { command: removeEdge(incident[0]?.id ?? '') }
          : { command: removeNode(id) };
      },
    },
  ],
};

describe('patchNodes', () => {
  it('sætter felter i flere noder i ét trin, og inversen genskaber dokumentet', () => {
    const doc = baseDoc();
    const command = patchNodes(
      new Map([
        ['a', { x: 5 }],
        ['c', { x: 7, z: 'ny' }],
      ]),
    );
    const { doc: next, inverse } = command.apply(doc);
    expect(next.nodes.map((n) => n.data)).toEqual([
      { y: 0, x: 5 },
      { x: 100, y: 0 },
      { y: 0, x: 7, z: 'ny' },
    ]);
    expect(inverse.apply(next).doc.nodes.map((n) => [n.id, n.data.x, n.data.z])).toEqual([
      ['a', 0, undefined],
      ['b', 100, undefined],
      ['c', 200, undefined],
    ]);
  });

  it('afviser en ukendt node', () => {
    expect(() => patchNodes(new Map([['?', { x: 1 }]])).apply(baseDoc())).toThrow(CommandError);
  });
});

describe('moveElements', () => {
  it('bruger typens egen moveElements, når den findes', () => {
    const own = vi.fn(() => ({ command: setNodeData('a', 'x', 1) }));
    const relayout = vi.fn(layoutOf);
    const effect = moveElements(
      { ...plainType, moveElements: own },
      context(baseDoc()),
      new Map([['a', { x: 1, y: 0 }]]),
      relayout,
      'Flyt',
    );
    expect(own).toHaveBeenCalledOnce();
    expect(relayout).not.toHaveBeenCalled();
    expect(effect?.command).toBeDefined();
  });

  it('standard: moveNode for hvert element som én kommando, med nyt layout imellem', () => {
    const doc = baseDoc();
    const relayout = vi.fn(layoutOf);
    const moves = new Map([
      ['a', { x: 10, y: 0 }],
      ['c', { x: 30, y: 0 }],
    ]);
    const effect = moveElements(plainType, context(doc), moves, relayout, 'Flyt');
    expect(relayout).toHaveBeenCalledTimes(2);
    // Markeringen ændres ikke af en samlet flytning.
    expect(effect?.select).toBeUndefined();
    const history = execute(doc, createHistory(), effect?.command ?? patchNodes(new Map()));
    expect([xOf(history.doc, 'a'), xOf(history.doc, 'c')]).toEqual([10, 30]);
    expect(history.history.past).toHaveLength(1);
    const back = undo(history.doc, history.history);
    expect(back?.doc).toEqual(doc);
    expect(back && redo(back.doc, back.history)?.doc).toEqual(history.doc);
  });

  it('uden moveNode eller uden flytninger sker der intet', () => {
    const doc = baseDoc();
    expect(
      moveElements({ keyboard: [] }, context(doc), new Map([['a', { x: 1, y: 0 }]]), layoutOf, 'F'),
    ).toBeNull();
    expect(moveElements(plainType, context(doc), new Map(), layoutOf, 'F')).toBeNull();
  });
});

describe('deleteElements', () => {
  it('standard: Delete-tasten for hvert element, kanter først, som ét undo-trin', () => {
    const doc = baseDoc();
    const effect = deleteElements(plainType, context(doc), ['a', 'e1', 'c'], layoutOf, 'Slet');
    expect(effect?.select).toBeNull();
    const result = execute(doc, createHistory(), effect?.command ?? patchNodes(new Map()));
    expect(result.doc.nodes.map((n) => n.id)).toEqual(['b']);
    expect(result.doc.edges).toEqual([]);
    expect(undo(result.doc, result.history)?.doc).toEqual(doc);
  });

  it('bruger typens egen deleteElements, når den findes', () => {
    const own = vi.fn(() => ({ command: removeNode('b'), select: null }));
    deleteElements({ ...plainType, deleteElements: own }, context(baseDoc()), ['b'], layoutOf, 'S');
    expect(own).toHaveBeenCalledWith(expect.anything(), ['b']);
  });

  it('edgesFirst lægger kanter før noder og bevarer rækkefølgen', () => {
    expect(edgesFirst(baseDoc(), ['a', 'e1', 'c', 'x'])).toEqual(['e1', 'x', 'a', 'c']);
  });
});
