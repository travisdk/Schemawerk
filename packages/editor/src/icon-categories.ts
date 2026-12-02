// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Kategorier til ikonvælgeren. Lucide følger ikke med kategorier i pakken, så de er knyttet til ikon-navnene
 * (et ikon hører til den første kategori der har en af dets navnedele). Ukendte ikoner hører til "other".
 */

import { CATEGORY_WORDS } from './icon-category-words';

export const ICON_CATEGORIES = [
  'arrows',
  'people',
  'communication',
  'files',
  'media',
  'devices',
  'nature',
  'travel',
  'food',
  'tools',
  'symbols',
  'other',
] as const;

export type IconCategory = (typeof ICON_CATEGORIES)[number];

const LOOKUP = new Map<string, IconCategory>();
for (const category of ICON_CATEGORIES) {
  if (category === 'other') continue;
  for (const part of CATEGORY_WORDS[category]) if (!LOOKUP.has(part)) LOOKUP.set(part, category);
}

/** Kategorien for et Lucide-navn (fx "rocket" → travel, "user-check" → people). */
export function iconCategoryOf(name: string): IconCategory {
  for (const part of name.split('-')) {
    const category = LOOKUP.get(part);
    if (category) return category;
  }
  return 'other';
}
