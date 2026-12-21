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
  // Et dobbeltklik på et medlem af en markeret gruppe går ind i gruppen og markerer kun medlemmet.
  if (state.multi.length > 1 && state.multi.includes(nodeId) && state.type.selectionGroup) {
    const group = state.type.selectionGroup(state.doc, nodeId);
    if (group.length > 1 && group.every((id) => state.multi.includes(id))) {
      event?.stopPropagation();
      store.setState({ selection: nodeId, multi: [] });
      return;
    }
  }
  if (state.type.levels?.opensOnDoubleClick?.(state.doc, nodeId)) {
    event?.stopPropagation();
    state.dispatch({ scope: nodeId });
  } else state.startEdit(nodeId);
}
