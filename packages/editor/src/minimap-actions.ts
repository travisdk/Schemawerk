// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { getPreferences, setPreferences } from './preferences';
import { nextMinimapMode } from './minimap-visibility';
import type { EditorStore } from './store';

/** Slår minikortet til eller fra (knappen og Alt+M) og gemmer valget i indstillingerne. */
export function toggleMinimap(store: EditorStore): void {
  const { minimapShown } = store.getState();
  setPreferences({ ...getPreferences(), minimap: nextMinimapMode(minimapShown) });
}
