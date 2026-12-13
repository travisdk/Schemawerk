// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter } from '@schemawerk/core';

/** Fokus og filtre huskes pr. løsning eller mappe (browserens og desktop-appens lokale lager). */

export const CODE_FOCUS_KEY = 'schemawerk.codeFocus';
/** De senest brugte mapper; ældre glemmes, så lageret ikke vokser uden grænse. */
const LIMIT = 30;

export interface RememberedFocus {
  readonly filter: CodeFilter;
  readonly includePrivate: boolean;
  readonly foldInherited: boolean;
  readonly target: 'class' | 'er';
}

type Stored = Record<string, RememberedFocus>;

function readAll(): Stored {
  try {
    const raw = globalThis.localStorage?.getItem(CODE_FOCUS_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;
    return value && typeof value === 'object' ? (value as Stored) : {};
  } catch {
    return {};
  }
}

const listOf = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** Lageret kan være redigeret eller skrevet af en ældre version; kun kendte felter bruges. */
export function loadFocus(key: string): RememberedFocus | null {
  const found = readAll()[key];
  if (!found || typeof found !== 'object') return null;
  const filter = (found.filter ?? {}) as Record<string, unknown>;
  const focus = ['domain', 'ef', 'projects', 'all'].find((f) => f === filter.focus);
  const around = filter.around as { types?: unknown; depth?: unknown } | undefined;
  return {
    includePrivate: found.includePrivate === true,
    foldInherited: found.foldInherited === true,
    target: found.target === 'er' ? 'er' : 'class',
    filter: {
      ...(focus ? { focus: focus as NonNullable<CodeFilter['focus']> } : {}),
      ...(Array.isArray(filter.projects) ? { projects: listOf(filter.projects) } : {}),
      roles: listOf(filter.roles) as NonNullable<CodeFilter['roles']>,
      include: listOf(filter.include),
      exclude: listOf(filter.exclude),
      ...(around && typeof around.depth === 'number'
        ? { around: { types: listOf(around.types), depth: around.depth } }
        : {}),
    },
  };
}

export function storeFocus(key: string, value: RememberedFocus): void {
  try {
    const others = Object.entries(readAll()).filter(([k]) => k !== key);
    const next = Object.fromEntries([[key, value], ...others].slice(0, LIMIT));
    globalThis.localStorage?.setItem(CODE_FOCUS_KEY, JSON.stringify(next));
  } catch {
    // Et fuldt eller blokeret lager må ikke forhindre importen.
  }
}

/** Nøglen: mappens fulde sti når den kendes, ellers løsningsfilens eller den øverste mappes navn. */
export function focusKey(files: readonly { readonly path: string }[], root?: string): string {
  if (root) return root;
  const solution = files.find((f) => /\.slnx?$/i.test(f.path));
  return solution?.path ?? files[0]?.path.split('/')[0] ?? '';
}
