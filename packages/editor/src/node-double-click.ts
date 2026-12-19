// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorStore } from './store';

/**
 * Dobbeltklik på en node: åbner dens underdiagram, hvis typen siger det, ellers redigeres teksten.
 * Når et niveau åbnes, stoppes dobbeltklikket her, så lærredet ikke også opretter et nyt element.
 */
export function doubleClickNode(
  store: EditorStore,
  nodeId: string,
  event?: { stopPropagation(): void },
): void {
  const state = store.getState();
  if (state.type.levels?.opensOnDoubleClick?.(state.doc, nodeId)) {
    event?.stopPropagation();
    state.dispatch({ scope: nodeId });
  } else state.startEdit(nodeId);
}
