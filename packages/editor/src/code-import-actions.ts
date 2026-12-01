// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportResult } from '@schemawerk/core';
import type { PlatformServices } from './platform';
import { isDirty, type EditorStore } from './store';
import { t } from './messages';

/**
 * Indlæser et diagram bygget af kode som et nyt, ugemt dokument. Spørger først, hvis det åbne
 * dokument har ugemte ændringer. Advarslerne vises samlet af dialogen bagefter.
 */
export async function loadCodeImport(
  store: EditorStore,
  platform: PlatformServices,
  result: ImportResult,
): Promise<boolean> {
  const state = store.getState();
  if (state.editing) state.cancelEdit();
  if (isDirty(store.getState()) && !(await platform.confirm(t('confirm.discard')))) return false;
  store.getState().loadDocument(result.document, { name: null, ref: null, dirty: true });
  return true;
}
