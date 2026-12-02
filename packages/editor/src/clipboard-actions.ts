// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramFragment, Point } from '@schemawerk/core';
import { fragmentOrigin } from './context-menu-items';
import { clipboardEntry, nextPasteOffset, storeFragment } from './clipboard';
import type { EditorStore } from './store';
import { t } from './messages';

/**
 * Indsætter et kopieret udsnit lidt forskudt (eller med øverste venstre hjørne ved `at`);
 * det indsatte markeres. Uden diagramtypens paste meldes det som fejl.
 */
export function pasteFragment(store: EditorStore, fragment: DiagramFragment, at?: Point): void {
  const state = store.getState();
  if (!state.type.paste || state.editing || state.welcome) return;
  const origin = at ? fragmentOrigin(fragment) : null;
  const offset =
    at && origin ? { x: at.x - origin.x, y: at.y - origin.y } : nextPasteOffset(fragment);
  const effect = state.type.paste(state.context(), fragment, offset);
  if (!effect) {
    state.notify('error', t('notice.cannotPaste'));
    return;
  }
  state.dispatch(effect);
}

/**
 * Kopiér (eller klip) elementerne til udklipsholderen. Returnerer false når diagramtypen
 * ikke kan kopiere markeringen.
 */
export function copyElements(store: EditorStore, ids: readonly string[], cut: boolean): boolean {
  const state = store.getState();
  const fragment = state.type.copy?.(state.doc, ids);
  if (!fragment) return false;
  const text = storeFragment(fragment);
  void navigator.clipboard?.writeText(text).catch(() => undefined);
  if (cut) state.deleteElements(ids, t('command.cut'));
  else state.notify('info', t('notice.copied', { count: ids.length }));
  return true;
}

/** Dupliker: en forskudt kopi, uden at røre udklipsholderen. */
export function duplicateElements(store: EditorStore, ids: readonly string[]): boolean {
  const state = store.getState();
  const fragment = state.type.copy?.(state.doc, ids);
  if (!fragment) return false;
  pasteFragment(store, fragment);
  return true;
}

/** Indsæt fra editorens egen udklipsholder (fx fra højreklikmenuen). */
export function pasteFromClipboard(store: EditorStore, at?: Point): boolean {
  const entry = clipboardEntry();
  if (!entry) return false;
  if (at) pasteFragment(store, entry.fragment, at);
  else pasteFragment(store, entry.fragment);
  return true;
}
