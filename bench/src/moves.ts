// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { moveElements, type DiagramDocument, type LayoutResult } from '@schemawerk/core';
import type { EditorStore } from '@schemawerk/editor';
import { originsOf, shifted } from '../../packages/editor/src/group';

/**
 * Samme forløb som editoren bruger ved gruppetræk: forhåndsvisningen under
 * træk (Canvas) og den endelige flytning ved slip.
 */

/** Ét billede af forhåndsvisningen: de markerede flyttes (dx, dy), og layoutet beregnes. */
export function previewMove(
  store: EditorStore,
  ids: readonly string[],
  dx: number,
  dy: number,
): LayoutResult {
  const { type, doc, layout, selection, measure } = store.getState();
  const relayout = (d: DiagramDocument) => type.layout(d, { measureText: measure });
  const moves = shifted(originsOf(layout, ids), dx, dy);
  const effect = moveElements(type, { doc, layout, selection }, moves, relayout, 'flyt');
  return effect?.command ? relayout(effect.command.apply(doc).doc) : layout;
}

/** Den endelige flytning ved slip: ét undo-trin, nyt layout i storen. */
export function finalMove(store: EditorStore, ids: readonly string[], dx: number, dy: number) {
  const state = store.getState();
  state.moveElements(shifted(originsOf(state.layout, ids), dx, dy), 'flyt');
}
