// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect } from 'react';
import { useStore } from '@xyflow/react';
import { useEditor, useEditorStore } from './context';
import { minimapShown } from './minimap-visibility';
import { usePreferences } from './preferences';

/**
 * Om minikortet vises nu: indstillingen og udsnittet i lærredet. Resultatet skrives til storen, så
 * knappen og genvejen ved hvad der er synligt. Skal være inde i ReactFlow.
 */
export function useMinimapSync(): boolean {
  const store = useEditorStore();
  const bounds = useEditor((s) => s.layout.bounds);
  const mode = usePreferences().minimap;
  const transform = useStore((s) => s.transform);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const shown = minimapShown(mode, bounds, { transform, width, height });
  useEffect(() => store.getState().setMinimapShown(shown), [store, shown]);
  return shown;
}
