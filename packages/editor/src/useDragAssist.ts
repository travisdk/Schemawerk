// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useRef } from 'react';
import type { DiagramDocument, DragAssist, LayoutResult, Point } from '@schemawerk/core';
import { useEditor } from './context';
import type { EditorStore } from './store';

/**
 * Træk-hjælpen for det der trækkes lige nu: den endelige position (gitter, kanter og midter på linje
 * med andre elementer, rækker på linje) og hjælpelinjerne. Alt holdt nede slår hjælpen fra.
 */
export function useDragAssist(
  dragPosition: { id: string; x: number; y: number } | null,
  groupDrag: unknown,
  layout: LayoutResult,
  doc: DiagramDocument,
  selection: string | null,
) {
  const type = useEditor((s) => s.type);
  const altKey = useRef(false);
  const assist = useMemo<DragAssist | null>(() => {
    if (!dragPosition || groupDrag || !type.dragAssist) return null;
    const ctx = { doc, layout, selection };
    return type.dragAssist(ctx, dragPosition.id, dragPosition, { alt: altKey.current });
  }, [dragPosition, groupDrag, type, doc, layout, selection]);
  return { assist, altKey };
}

/** Positionen en node slippes på: efter træk-hjælpen, ellers hvor React Flow lagde den. */
export function droppedAt(
  state: ReturnType<EditorStore['getState']>,
  id: string,
  position: Point,
  alt: boolean,
): Point {
  const assist = state.type.dragAssist?.(state.context(), id, position, { alt });
  return assist?.position ?? position;
}
