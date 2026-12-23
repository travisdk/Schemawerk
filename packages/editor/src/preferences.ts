// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useSyncExternalStore } from 'react';
import { getLocale, getStoredLocale, resolveLocale, setStoredLocale } from '@schemawerk/core';
import { LINE_PREFERENCES, type LinePreference } from './line-preference';
import { MINIMAP_MODES, type MinimapMode } from './minimap-visibility';

/** Lyst eller mørkt tema; "system" følger styresystemet. */
export type ThemePreference = 'system' | 'light' | 'dark';

/** Brugerens indstillinger (ud over sproget, som @schemawerk/core gemmer). */
export interface Preferences {
  readonly theme: ThemePreference;
  /** Tips nederst på lærredet (genveje og musebetjening). */
  readonly showHints: boolean;
  /** Minikortet i hjørnet: automatisk, altid til eller altid fra. */
  readonly minimap: MinimapMode;
  /** Linjeføring i nye og importerede diagrammer: automatisk, rette vinkler eller lige. */
  readonly lines: LinePreference;
  /** Sidepanelet med palet og egenskaber (typer med `sidePanel`): foldet ud eller sammen. */
  readonly sidePanel: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  showHints: true,
  minimap: 'auto',
  lines: 'auto',
  sidePanel: true,
};

/** Sprog der kan vælges, med navnet på sproget selv (så man kan finde sit eget). */
export const LANGUAGES: readonly { readonly id: string; readonly label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'da', label: 'Dansk' },
];

const STORAGE_KEY = 'schemawerk.preferences';

function read(): Preferences {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return {
      theme:
        parsed.theme === 'light' || parsed.theme === 'dark'
          ? parsed.theme
          : DEFAULT_PREFERENCES.theme,
      showHints:
        typeof parsed.showHints === 'boolean' ? parsed.showHints : DEFAULT_PREFERENCES.showHints,
      minimap: MINIMAP_MODES.find((m) => m === parsed.minimap) ?? DEFAULT_PREFERENCES.minimap,
      lines: LINE_PREFERENCES.find((l) => l === parsed.lines) ?? DEFAULT_PREFERENCES.lines,
      sidePanel: parsed.sidePanel !== false,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

let current = read();
const listeners = new Set<() => void>();

export function getPreferences(): Preferences {
  return current;
}

/** Gemmer indstillingerne, anvender temaet og giver besked til komponenter der bruger dem. */
export function setPreferences(next: Preferences): void {
  current = next;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Indstillingerne gælder bare ikke efter genstart.
  }
  applyTheme(next.theme);
  for (const listener of listeners) listener();
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getPreferences,
    getPreferences,
  );
}

/** Sætter `data-theme` på dokumentet; CSS'en og eksporten følger den. */
export function applyTheme(theme: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/** Det valgte sprog, eller "system" når appen følger styresystemets sprog. */
export function getLanguagePreference(): string {
  return getStoredLocale() ?? 'system';
}

/** Gemmer sprogvalget; det slår først igennem, når appen indlæses igen. */
export function setLanguagePreference(language: string): void {
  setStoredLocale(language === 'system' ? null : language);
}

/** Det sprog brugerfladen faktisk vises på (fx til `<html lang>`). */
export function activeLanguage(): string {
  return resolveLocale(
    getLocale(),
    LANGUAGES.map((l) => l.id),
  );
}
