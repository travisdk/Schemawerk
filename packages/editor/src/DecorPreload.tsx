// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect } from 'react';
import { lucideNamesIn } from '@schemawerk/core';
import { useEditor } from './context';
import { preloadLucide } from './lucide-library';

/**
 * Henter de Lucide-ikoner dokumentet bruger, så de vises med det samme når dokumentet åbnes eller ændres
 * (ikke først når ikonvælgeren åbnes). Ukendte navne springes over.
 */
export function DecorPreload() {
  const doc = useEditor((s) => s.doc);
  useEffect(() => {
    void preloadLucide(lucideNamesIn(doc.nodes));
  }, [doc]);
  return null;
}
