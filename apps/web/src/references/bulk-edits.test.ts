// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  createHistory,
  deleteElements,
  execute,
  moveElements,
  redo,
  undo,
  type DiagramDocument,
  type DiagramType,
  type EditorContext,
  type Point,
} from '@schemawerk/core';
import { build, EXAMPLES, types } from './examples';

/**
 * Flyt og slet mange elementer i alle diagramtyper: typens egen
 * kapabilitet (eller standardimplementeringen) giver ét undo-trin, og undo
 * og redo genskaber dokumentet præcist. Sletning giver det samme som at tage
 * elementerne ét ad gangen; ved flytning lander hvert element dér, det blev
 * trukket hen (ét ad gangen kunne flytte et element to gange, hvis det først
 * landede i en svømmebane eller ramme, der derefter selv blev flyttet).
 */
const SAMPLES = [
  'mindmap',
  'class-straight',
  'usecase-straight',
  'state-straight',
  'activity-straight',
  'sequence',
  'er-straight',
];

function sample(name: string): { type: DiagramType; doc: DiagramDocument } {
  const example = EXAMPLES.find((e) => e.name === name);
  const type = example && types[example.type];
  if (!example || !type) throw new Error(`Mangler eksempel ${name}`);
  const doc = build(example);
  return { type, doc: type.id === 'mindmap' ? withFreeTopics(doc) : doc };
}

/** I mind map kan kun frie emner flyttes frit; resten hænger i træet. Eksemplet får tre frie emner. */
function withFreeTopics(doc: DiagramDocument): DiagramDocument {
  const free = ['x', 'y', 'z'].map((id, i) => ({
    id: `free-${id}`,
    type: 'mindmap.topic',
    text: `Frit ${id}`,
    data: { free: true, x: 600 + 200 * i, y: 400 },
  }));
  return { ...doc, nodes: [...doc.nodes, ...free] };
}

const contextOf = (type: DiagramType, doc: DiagramDocument): EditorContext => ({
  doc,
  layout: type.layout(doc),
  selection: null,
});

/** Typen uden egne flyt/slet-kapabiliteter, så standardimplementeringen bruges. */
const plain = (type: DiagramType): DiagramType => ({
  ...type,
  moveElements: undefined,
  deleteElements: undefined,
});

/** Udfører kommandoen som ét trin i historikken og tjekker undo/redo. */
function roundTrip(doc: DiagramDocument, command: Parameters<typeof execute>[2]) {
  const done = execute(doc, createHistory(), command);
  expect(done.history.past).toHaveLength(1);
  const undone = undo(done.doc, done.history);
  expect(undone?.doc).toEqual(doc);
  const redone = undone && redo(undone.doc, undone.history);
  expect(redone?.doc).toEqual(done.doc);
  return done.doc;
}

/** Noder der kan flyttes frit, uden dem der alligevel følger med en anden. */
function movable(type: DiagramType, doc: DiagramDocument, count: number): string[] {
  const free = type.id === 'mindmap';
  const ids = doc.nodes
    .filter((n) => (type.canDrag?.(doc, n.id) ?? false) && (!free || n.data.free === true))
    .map((n) => n.id);
  const carried = new Set(ids.flatMap((id) => type.movesAlong?.(doc, id) ?? []));
  return ids.filter((id) => !carried.has(id)).slice(0, count);
}

describe.each(SAMPLES)('flyt og slet mange: %s', (name) => {
  it('sletning af flere er ét undo-trin og samme resultat som én ad gangen', () => {
    const { type, doc } = sample(name);
    const relayout = (d: DiagramDocument) => type.layout(d);
    const nodes = doc.nodes.filter((n) => type.defaultSelection(doc) !== n.id).slice(1, 3);
    // Kanter kan kun markeres (og dermed slettes) i typer med forbindelser.
    const edges = type.connectionKinds ? doc.edges.slice(-1) : [];
    const ids = [...nodes.map((n) => n.id), ...edges.map((e) => e.id)];
    const effect = deleteElements(type, contextOf(type, doc), ids, relayout, 'Slet');
    expect(effect?.command).toBeDefined();
    expect(effect?.select).toBeNull();
    const after = roundTrip(doc, effect?.command ?? never());
    for (const id of ids)
      expect(after.nodes.some((n) => n.id === id) || after.edges.some((e) => e.id === id)).toBe(
        false,
      );
    const oneByOne = deleteElements(plain(type), contextOf(type, doc), ids, relayout, 'Slet');
    expect(oneByOne?.command?.apply(doc).doc).toEqual(after);
  });

  it('flytning af flere er ét undo-trin, og hvert element lander dér det blev trukket hen', () => {
    const { type, doc } = sample(name);
    const relayout = (d: DiagramDocument) => type.layout(d);
    const ctx = contextOf(type, doc);
    // Sekvensdiagrammer flytter én deltager ad gangen, og kun et langt træk ændrer rækkefølgen.
    const single = type.multiSelect === false;
    const ids = movable(type, doc, single ? 1 : 3);
    const delta = single ? { x: 400, y: 0 } : { x: 60, y: 40 };
    const moves = new Map<string, Point>();
    for (const id of ids) {
      const item = ctx.layout.nodes.get(id);
      if (item) moves.set(id, { x: item.x + delta.x, y: item.y + delta.y });
    }
    const effect = moveElements(type, ctx, moves, relayout, 'Flyt');
    if (!type.moveNode) {
      expect(effect).toBeNull();
      return;
    }
    expect(effect?.command).toBeDefined();
    const after = roundTrip(doc, effect?.command ?? never());
    const layout = type.layout(after);
    if (single) {
      const id = ids[0] ?? '';
      expect(after.nodes.findIndex((n) => n.id === id)).not.toBe(
        doc.nodes.findIndex((n) => n.id === id),
      );
      return;
    }
    for (const id of ids) {
      const target = moves.get(id);
      const item = layout.nodes.get(id);
      // Positioner lægges på gitteret (20), så de kan afvige lidt fra det præcise mål.
      expect(Math.abs((item?.x ?? 0) - (target?.x ?? 0))).toBeLessThanOrEqual(10);
      expect(Math.abs((item?.y ?? 0) - (target?.y ?? 0))).toBeLessThanOrEqual(10);
    }
    // Uden rammer i spil giver det samme som at flytte dem én ad gangen.
    if (name === 'class-straight' || name === 'er-straight') {
      const oneByOne = moveElements(plain(type), ctx, moves, relayout, 'Flyt');
      expect(oneByOne?.command?.apply(doc).doc).toEqual(after);
    }
  });
});

function never(): never {
  throw new Error('Ingen kommando');
}
