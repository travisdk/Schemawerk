// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo } from 'react';
import type { DragAssist } from '@schemawerk/core';
import { useEditor } from './context';
import { previewLayout } from './drag-preview-layout';
import type { GroupDrag } from './useDragPreview';

/** Det layout lærredet viser: dokumentets, eller forhåndslayoutet mens der trækkes. */
export function useShownLayout(
  dragPosition: { id: string; x: number; y: number } | null,
  groupDrag: GroupDrag | null,
  assist: DragAssist | null,
) {
  const type = useEditor((s) => s.type);
  const doc = useEditor((s) => s.doc);
  const layout = useEditor((s) => s.layout);
  const selection = useEditor((s) => s.selection);
  const measure = useEditor((s) => s.measure);
  const scope = useEditor((s) => s.scope);
  const resizing = useEditor((s) => s.resizing);
  return useMemo(() => {
    const state = { type, doc, layout, selection, measure, scope, resizing };
    return previewLayout(state, dragPosition, groupDrag, assist);
  }, [dragPosition, groupDrag, assist, type, doc, layout, selection, measure, scope, resizing]);
}
