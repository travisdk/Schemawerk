// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { selectedIds } from './selection';
import type { EditorStore } from './store';
import { decorCommandFor, type DecorOp } from './decor-ops';

/** Udfører en ikon- eller markørændring på de markerede elementer (ét undo-trin). False hvis intet ændrede sig. */
export function runDecor(store: EditorStore, op: DecorOp): boolean {
  const state = store.getState();
  const ids = selectedIds(state);
  if (ids.length === 0) return false;
  const command = decorCommandFor(state.doc, ids, op);
  if (!command) return false;
  return state.dispatch({ command });
}
