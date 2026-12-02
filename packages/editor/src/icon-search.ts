// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { iconCategoryOf, type IconCategory } from './icon-categories';

/** Lucide-navne der matcher søgningen (alle ord skal indgå i navnet) og kategorien ('all' = alle). */
export function searchIcons(
  names: readonly string[],
  query: string,
  category: IconCategory | 'all',
): string[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  return names.filter(
    (name) =>
      (category === 'all' || iconCategoryOf(name) === category) &&
      tokens.every((token) => name.includes(token)),
  );
}
