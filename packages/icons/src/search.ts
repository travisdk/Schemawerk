// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { iconCategoryOf, type IconCategory } from './categories';
import { KEYWORDS } from './keywords';

/** Hvor godt et ord passer på et ikon: lavere er bedre, null betyder intet match. */
function score(name: string, token: string): number | null {
  const words = KEYWORDS.get(name) ?? [];
  if (name === token || words.includes(token)) return 0;
  if (name.startsWith(token) || words.some((w) => w.startsWith(token))) return 1;
  if (name.includes(token)) return 2;
  return null;
}

/**
 * Lucide-navne der matcher søgningen (alle ord skal findes i navnet eller i søgeordene, dansk eller
 * engelsk) og kategorien ('all' = alle). De bedste kommer først; ved lige gode beholdes rækkefølgen.
 */
export function searchIcons(
  names: readonly string[],
  query: string,
  category: IconCategory | 'all',
): string[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found: { name: string; rank: number }[] = [];
  for (const name of names) {
    if (category !== 'all' && iconCategoryOf(name) !== category) continue;
    let rank = 0;
    for (const token of tokens) {
      const s = score(name, token);
      if (s === null) {
        rank = -1;
        break;
      }
      rank += s;
    }
    if (rank >= 0) found.push({ name, rank });
  }
  return found.sort((a, b) => a.rank - b.rank).map((f) => f.name);
}
