// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorStore } from './store';

/** Dobbeltklik på en node: åbner dens underdiagram, hvis typen siger det, ellers redigeres teksten. */
export function doubleClickNode(store: EditorStore, nodeId: string): void {
  const state = store.getState();
  if (state.type.levels?.opensOnDoubleClick?.(state.doc, nodeId)) state.dispatch({ scope: nodeId });
  else state.startEdit(nodeId);
}
