// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ComponentType } from 'react';
import { lucideMarkup } from '@schemawerk/core';

/**
 * Lucide-ikonerne indlæses hver for sig, første gang de bruges: et ikon i et åbent dokument, eller et ikon
 * ikonvælgeren viser. Opslaget af navne (`dynamicIconImports`) hentes først når det skal bruges, så
 * programmets opstart ikke påvirkes. Ikonerne er ISC-licenserede (se THIRD_PARTY_LICENSES.txt).
 */

export interface LucideModule {
  readonly default: ComponentType<{
    readonly size?: number;
    readonly 'aria-hidden'?: boolean | 'true';
  }>;
  readonly __iconData: {
    readonly node: readonly (readonly [string, Readonly<Record<string, string | number>>])[];
  };
}

type Loader = () => Promise<unknown>;

const loaded = new Map<string, LucideModule>();
const unknown = new Set<string>();
const listeners = new Set<() => void>();
let names: Promise<Readonly<Record<string, Loader>>> | null = null;

function library(): Promise<Readonly<Record<string, Loader>>> {
  names ??= import('lucide-react/dynamicIconImports').then((m) => m.default);
  return names;
}

/** Alle navne og aliaser (fx "rocket", "alarm-check"); indlæser opslaget første gang. */
export async function lucideNames(): Promise<string[]> {
  return Object.keys(await library());
}

/** Et ikon hvis det allerede er indlæst; ellers null (brug loadLucide først). */
export function cachedLucide(name: string): LucideModule | null {
  return loaded.get(name) ?? null;
}

/** Navnet findes ikke i biblioteket (fx et ikon fra en nyere version). */
export const isUnknownLucide = (name: string): boolean => unknown.has(name);

export async function loadLucide(name: string): Promise<LucideModule | null> {
  const hit = loaded.get(name);
  if (hit) return hit;
  const loader = (await library())[name];
  if (!loader) {
    unknown.add(name);
    for (const listener of listeners) listener();
    return null;
  }
  const mod = (await loader()) as LucideModule;
  loaded.set(name, mod);
  for (const listener of listeners) listener();
  return mod;
}

export function subscribeLucide(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Indlæser de angivne ikoner (ukendte navne springes over). */
export async function preloadLucide(names: readonly string[]): Promise<void> {
  await Promise.all(names.map((name) => loadLucide(name)));
}

/** SVG-indhold pr. ikon-navn, til eksport af vektorer. Ukendte navne udelades. */
export async function lucideMarkupFor(names: readonly string[]): Promise<Map<string, string>> {
  const markup = new Map<string, string>();
  await Promise.all(
    names.map(async (name) => {
      const mod = await loadLucide(name);
      if (mod) markup.set(name, lucideMarkup(mod.__iconData.node));
    }),
  );
  return markup;
}
