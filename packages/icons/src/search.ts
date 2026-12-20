// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { iconCategoryOf, type IconCategory } from './categories';
import { KEYWORDS } from './keywords';
import type { IconSetId } from './sets';

/** Et ikon i søgningen: sæt, navn og kategori. */
export interface CatalogEntry {
  readonly set: IconSetId;
  readonly name: string;
  readonly category: IconCategory;
}

/** Hvor godt et ord passer på et ikon: lavere er bedre, null betyder intet match. */
function score(name: string, token: string): number | null {
  const words = KEYWORDS.get(name) ?? [];
  if (name === token || words.includes(token)) return 0;
  if (name.startsWith(token) || words.some((w) => w.startsWith(token))) return 1;
  if (name.includes(token)) return 2;
  return null;
}

/** Samlet rang for et ikon (alle ord skal matche), eller null. */
function rankOf(name: string, tokens: readonly string[]): number | null {
  let rank = 0;
  for (const token of tokens) {
    const s = score(name, token);
    if (s === null) return null;
    rank += s;
  }
  return rank;
}

/**
 * Ikoner der matcher søgningen i begge sæt (alle ord skal findes i navnet eller i søgeordene, dansk eller
 * engelsk), filtreret på sæt og kategori. Vises «alle sæt» et navn i både Lucide og Tabler, vises kun
 * Lucide-udgaven. De bedste kommer først; ved lige gode beholdes rækkefølgen i `entries` (Lucide først).
 */
export function searchCatalog(
  entries: readonly CatalogEntry[],
  query: string,
  category: IconCategory | 'all',
  set: IconSetId | 'all',
): CatalogEntry[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lucideNames = new Set(entries.filter((e) => e.set === 'lucide').map((e) => e.name));
  const found: { entry: CatalogEntry; rank: number }[] = [];
  for (const entry of entries) {
    if (set !== 'all' && entry.set !== set) continue;
    if (set === 'all' && entry.set === 'tabler' && lucideNames.has(entry.name)) continue;
    if (category !== 'all' && entry.category !== category) continue;
    const rank = rankOf(entry.name, tokens);
    if (rank !== null) found.push({ entry, rank });
  }
  return found.sort((a, b) => a.rank - b.rank).map((f) => f.entry);
}

/** Lucide-navne der matcher søgningen og kategorien (se `searchCatalog`). */
export function searchIcons(
  names: readonly string[],
  query: string,
  category: IconCategory | 'all',
): string[] {
  return searchCatalog(
    names.map((name) => ({ set: 'lucide', name, category: iconCategoryOf(name) })),
    query,
    category,
    'all',
  ).map((entry) => entry.name);
}
