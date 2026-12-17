// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  moveElements,
  type DiagramDocument,
  type DragAssist,
  type LayoutResult,
  type TextMeasurer,
} from '@schemawerk/core';
import { shifted } from './group';
import type { Resizing } from './store-types';
import type { GroupDrag } from './useDragPreview';
import type { EditorDiagramType } from './types';

/** Det layout der vises under et træk: dokumentet med den trukne node (eller hele markeringen) på plads. */
export function previewLayout(
  state: {
    type: EditorDiagramType;
    doc: DiagramDocument;
    layout: LayoutResult;
    selection: string | null;
    measure: TextMeasurer;
    scope: string | null;
    resizing: Resizing | null;
  },
  dragPosition: { id: string; x: number; y: number } | null,
  groupDrag: GroupDrag | null,
  assist: DragAssist | null,
): LayoutResult {
  const { type, doc, layout, selection, measure, scope } = state;
  const { resizing } = state;
  if (resizing) return resizedLayout(state, resizing);
  if (!dragPosition || !type.moveNode) return layout;
  const relayout = (d: DiagramDocument) => type.layout(d, { measureText: measure, scope });
  const ctx = { doc, layout, selection, scope };
  try {
    if (groupDrag) {
      // Hele markeringen i én operation og ét layout (typens moveElements).
      const start = groupDrag.origin.get(dragPosition.id);
      if (!start) return layout;
      const moves = shifted(groupDrag.origin, dragPosition.x - start.x, dragPosition.y - start.y);
      const effect = moveElements(type, ctx, moves, relayout, '');
      return effect?.command ? relayout(effect.command.apply(doc).doc) : layout;
    }
    const effect = type.moveNode(ctx, dragPosition.id, assist?.position ?? dragPosition);
    return effect?.command ? relayout(effect.command.apply(doc).doc) : layout;
  } catch {
    return layout;
  }
}

/** Layoutet som det bliver, hvis håndtaget slippes nu: linjer og ankre følger med. */
function resizedLayout(
  state: Parameters<typeof previewLayout>[0],
  { nodeId, bounds }: Resizing,
): LayoutResult {
  const { type, doc, layout, selection, measure, scope } = state;
  const effect = type.resizeNode?.({ doc, layout, selection, scope }, nodeId, bounds);
  if (!effect?.command) return layout;
  return type.layout(effect.command.apply(doc).doc, { measureText: measure, scope });
}
