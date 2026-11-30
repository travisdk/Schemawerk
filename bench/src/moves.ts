// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { LayoutResult, Point } from '@schemawerk/core';
import type { EditorStore } from '@schemawerk/editor';
import { combineEffects } from '../../packages/editor/src/combine';

/**
 * Samme forløb som editoren bruger ved gruppetræk: forhåndsvisningen under
 * træk (Canvas) og den endelige flytning ved slip.
 */
function origins(store: EditorStore, ids: readonly string[]): Map<string, Point> {
  const { layout } = store.getState();
  const result = new Map<string, Point>();
  for (const id of ids) {
    const item = layout.nodes.get(id);
    if (item) result.set(id, { x: item.x, y: item.y });
  }
  return result;
}

/** Ét billede af forhåndsvisningen: de markerede flyttes (dx, dy), og layoutet beregnes. */
export function previewMove(
  store: EditorStore,
  ids: readonly string[],
  dx: number,
  dy: number,
): LayoutResult {
  const state = store.getState();
  const { type, doc, layout, measure } = state;
  const origin = origins(store, ids);
  const moveNode = type.moveNode?.bind(type);
  if (!moveNode) throw new Error('Typen kan ikke flytte noder');
  const combined = combineEffects(
    { doc, layout, connectionKind: null },
    (d) => type.layout(d, { measureText: measure }),
    ids,
    (ctx, id) => {
      const p = origin.get(id);
      return p ? moveNode(ctx, id, { x: p.x + dx, y: p.y + dy }) : null;
    },
    'flyt',
  );
  return combined ? type.layout(combined.doc, { measureText: measure }) : layout;
}

/** Den endelige flytning ved slip: ét undo-trin, nyt layout i storen. */
export function finalMove(store: EditorStore, ids: readonly string[], dx: number, dy: number) {
  const state = store.getState();
  const origin = origins(store, ids);
  const moveNode = state.type.moveNode?.bind(state.type);
  if (!moveNode) throw new Error('Typen kan ikke flytte noder');
  state.applyToEach(
    ids,
    (ctx, id) => {
      const p = origin.get(id);
      return p ? moveNode(ctx, id, { x: p.x + dx, y: p.y + dy }) : null;
    },
    'flyt',
  );
}
