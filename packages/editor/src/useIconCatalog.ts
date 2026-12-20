// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useState } from 'react';
import { iconCategoryOf, type CatalogEntry } from '@schemawerk/icons';
import { lucideNames } from './lucide-library';
import { tablerIndex } from './tabler-library';

/**
 * Ikonerne i begge sæt til søgning (Lucide først). Navnene hentes første gang ikonvælgeren vises; hvert sæt
 * kommer så snart det er klar. Null mens intet er klart endnu.
 */
export function useIconCatalog(): readonly CatalogEntry[] | null {
  const [entries, setEntries] = useState<readonly CatalogEntry[] | null>(null);
  useEffect(() => {
    let alive = true;
    const lucide = lucideNames().then((names) =>
      names.map((name) => ({ set: 'lucide' as const, name, category: iconCategoryOf(name) })),
    );
    const tabler = tablerIndex().then((icons) =>
      icons.map(([name, category]) => ({ set: 'tabler' as const, name, category })),
    );
    void Promise.all([lucide, tabler]).then(([a, b]) => alive && setEntries([...a, ...b]));
    return () => {
      alive = false;
    };
  }, []);
  return entries;
}
