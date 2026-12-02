// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';
import type { en } from './locales/en';

type MarkerValueKey = Extract<keyof typeof en, `marker.value.${string}`>;

/**
 * Markører er ikoner med betydning. De er organiseret i kategorier, og et element har højst én
 * markør pr. kategori. En markør gemmes som `kategori:værdi` (fx `priority:3`) i `data.markers`.
 * Selve tegningen ligger i diagramtyperne; her er kun katalog, navne og regler.
 */

export const MARKER_CATEGORIES = {
  priority: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
  progress: ['0', '25', '50', '75', '100'],
  flag: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'],
  star: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'],
  face: ['happy', 'neutral', 'sad', 'surprised', 'angry'],
  status: ['yes', 'no', 'question', 'warning', 'idea', 'info'],
} as const;

export type MarkerCategory = keyof typeof MARKER_CATEGORIES;
export const MARKER_CATEGORY_IDS = Object.keys(MARKER_CATEGORIES) as MarkerCategory[];

/** Alle markør-id'er, fx "priority:3" og "flag:red". */
export const MARKER_IDS: readonly string[] = MARKER_CATEGORY_IDS.flatMap((category) =>
  MARKER_CATEGORIES[category].map((value) => `${category}:${value}`),
);

const KNOWN = new Set(MARKER_IDS);

export function markerId(category: MarkerCategory, value: string): string {
  return `${category}:${value}`;
}

/** Kategorien for et markør-id; null hvis id'et ikke findes i kataloget. */
export function markerCategoryOf(id: string): MarkerCategory | null {
  if (!KNOWN.has(id)) return null;
  return id.slice(0, id.indexOf(':')) as MarkerCategory;
}

export function isMarkerId(id: unknown): id is string {
  return typeof id === 'string' && KNOWN.has(id);
}

/** Næste markør i kategorien (efter den givne, ellers den første); efter den sidste kommer den første. */
export function nextMarkerId(category: MarkerCategory, current: string | null): string {
  const values = MARKER_CATEGORIES[category];
  const index = current ? values.findIndex((v) => markerId(category, v) === current) : -1;
  return markerId(category, values[(index + 1) % values.length] ?? values[0] ?? '');
}

/**
 * Sætter markøren i listen og fjerner den markør der var i samme kategori; ukendte markører droppes.
 * Listen returneres uændret i rækkefølge, med den nye markør på den gamles plads.
 */
export function withMarker(markers: readonly string[], id: string): string[] {
  const category = markerCategoryOf(id);
  if (!category) return [...markers];
  const result: string[] = [];
  let placed = false;
  for (const m of markers) {
    if (markerCategoryOf(m) !== category) {
      result.push(m);
    } else if (!placed) {
      result.push(id);
      placed = true;
    }
  }
  if (!placed) result.push(id);
  return result;
}

/** Fjerner markøren i kategorien. */
export function withoutCategory(markers: readonly string[], category: MarkerCategory): string[] {
  return markers.filter((m) => markerCategoryOf(m) !== category);
}

/** Gyldige markører fra et element; dubletter i samme kategori beholder den første. */
export function normalizeMarkers(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (!isMarkerId(item)) continue;
    const category = markerCategoryOf(item);
    if (result.some((m) => markerCategoryOf(m) === category)) continue;
    result.push(item);
  }
  return result;
}

/** Oversat kategorinavn, fx "Prioritet". */
export function markerCategoryLabel(category: MarkerCategory): string {
  return t(`marker.category.${category}`);
}

/** Oversat navn på én markør, fx "Prioritet 3" eller "Rød flag". */
export function markerLabel(id: string): string {
  const category = markerCategoryOf(id);
  if (!category) return id;
  return t(`marker.value.${id}` as MarkerValueKey);
}
