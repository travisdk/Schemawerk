// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect } from 'react';
import { iconRefsIn } from '@schemawerk/core';
import { useEditor } from './context';
import { preloadIcons } from './icon-library';

/**
 * Henter de ikoner dokumentet bruger (Lucide og Tabler), så de vises med det samme når dokumentet åbnes eller
 * ændres (ikke først når ikonvælgeren åbnes). Ukendte navne springes over.
 */
export function DecorPreload() {
  const doc = useEditor((s) => s.doc);
  useEffect(() => {
    void preloadIcons(iconRefsIn(doc.nodes));
  }, [doc]);
  return null;
}
