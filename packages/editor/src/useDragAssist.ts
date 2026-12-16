// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useRef } from 'react';
import type {
  DiagramDocument,
  DragAssist,
  EditorEffect,
  LayoutResult,
  Point,
} from '@schemawerk/core';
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

/** Det en node slippet på tomt lærred udløser: typens `dropOnCanvas`, ellers flytning efter træk-hjælpen. */
export function canvasDrop(
  state: ReturnType<EditorStore['getState']>,
  id: string,
  position: Point,
  alt: boolean,
): EditorEffect | null {
  const ctx = state.context();
  const onCanvas = state.type.dropOnCanvas?.(ctx, id, position);
  if (onCanvas) return onCanvas;
  if (!state.type.moveNode) return null;
  const assist = state.type.dragAssist?.(ctx, id, position, { alt });
  return state.type.moveNode(ctx, id, assist?.position ?? position);
}
