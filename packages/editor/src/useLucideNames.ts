// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useState } from 'react';
import { lucideNames } from './lucide-library';

/** Navnene i Lucide-biblioteket (indlæses første gang, så ikonvælgeren kan vises med det samme). Null mens de hentes. */
export function useLucideNames(): readonly string[] | null {
  const [names, setNames] = useState<readonly string[] | null>(null);
  useEffect(() => {
    let alive = true;
    void lucideNames().then((all) => alive && setNames(all));
    return () => {
      alive = false;
    };
  }, []);
  return names;
}
