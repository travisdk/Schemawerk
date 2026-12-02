// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** De senest brugte ikoner (ikon-strenge), nyeste først. Gemmes lokalt i browseren. */

export const RECENT_ICONS_KEY = 'schemawerk.recentIcons';
export const RECENT_ICONS_LIMIT = 12;

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readRecentIcons(storage: KeyValueStorage | null = defaultStorage()): string[] {
  try {
    const value: unknown = JSON.parse(storage?.getItem(RECENT_ICONS_KEY) ?? '[]');
    return Array.isArray(value)
      ? value.filter((v): v is string => typeof v === 'string').slice(0, RECENT_ICONS_LIMIT)
      : [];
  } catch {
    return [];
  }
}

/** Lægger ikonet først i listen (uden dubletter) og returnerer den nye liste. */
export function rememberIcon(
  ref: string,
  storage: KeyValueStorage | null = defaultStorage(),
): string[] {
  const next = [ref, ...readRecentIcons(storage).filter((r) => r !== ref)].slice(
    0,
    RECENT_ICONS_LIMIT,
  );
  try {
    storage?.setItem(RECENT_ICONS_KEY, JSON.stringify(next));
  } catch {
    // Lageret kan være fuldt eller blokeret; listen gælder så for denne session.
  }
  return next;
}

function defaultStorage(): KeyValueStorage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}
