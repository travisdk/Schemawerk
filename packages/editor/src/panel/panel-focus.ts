// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { getPreferences, setPreferences } from '../preferences';

export const panelId = 'dmx-side-panel';

let focusRequested = false;

/** Folder panelet sammen eller ud; med `focus` får paletten tastaturet, når det åbnes. */
export function toggleSidePanel(focus: boolean): void {
  const current = getPreferences();
  focusRequested = focus && !current.sidePanel;
  setPreferences({ ...current, sidePanel: !current.sidePanel });
}

/** Om det netop åbnede panel skal have tastaturet. */
export function takeFocusRequest(): boolean {
  const wanted = focusRequested;
  focusRequested = false;
  return wanted;
}

/** Genvejene: Alt+B folder sammen og ud, F6 (`focusOnly`) går til paletten og folder ud om nødvendigt. */
export function runSidePanel(focusOnly: boolean): void {
  if (!focusOnly || !getPreferences().sidePanel) toggleSidePanel(true);
  else document.querySelector<HTMLElement>(`#${panelId} [data-pick]`)?.focus();
}
