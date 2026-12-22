// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect, Point } from '@schemawerk/core';
import { assistDrag, exactPoint, moveNodeTo, type RowTarget } from '@schemawerk/diagram-common';
import { rowCenter } from './layout';
import { rowIndexFor } from './fk-resolve';

/**
 * De steder på en entitet, hvor en kolonne skal ligge i samme højde som den anden ende af relationen
 * (dennes kolonne, eller midten af entiteten, hvis relationen ikke er koblet til en kolonne dér).
 */
export function rowTargets(ctx: EditorContext, id: string): RowTarget[] {
  const targets: RowTarget[] = [];
  for (const edge of ctx.doc.edges) {
    const end = edge.source === id ? 'source' : edge.target === id ? 'target' : null;
    if (!end || edge.source === edge.target) continue;
    const mine = rowIndexFor(ctx.doc, edge, end);
    const other = ctx.layout.nodes.get(end === 'source' ? edge.target : edge.source);
    if (mine === null || !other) continue;
    const theirs = rowIndexFor(ctx.doc, edge, end === 'source' ? 'target' : 'source');
    const at = theirs === null ? other.y + other.height / 2 : rowCenter(other.y, theirs);
    targets.push({ offset: rowCenter(0, mine), at, span: [other.x, other.x + other.width] });
  }
  return targets;
}

/** Positioner (øverste kant) hvor en række ligger på linje med den anden ende, uden for gitteret. */
export function alignedTops(ctx: EditorContext, id: string): number[] {
  return rowTargets(ctx, id).map((t) => Math.round(t.at - t.offset));
}

export const erDragAssist = (
  ctx: EditorContext,
  id: string,
  position: { x: number; y: number },
  options: { readonly alt: boolean },
) => assistDrag(ctx, id, position, options, rowTargets(ctx, id));

/** Et tryk på en piletast: stopper på den lige position, hvis tastetrykket passerer den. */
export function erNudge(ctx: EditorContext, id: string, to: Point): EditorEffect | null {
  const shown = ctx.layout.nodes.get(id);
  let y = to.y;
  if (shown && to.y !== shown.y) {
    const direction = Math.sign(to.y - shown.y);
    const passed = alignedTops(ctx, id)
      .filter((a) => (a - shown.y) * direction > 0 && (to.y - a) * direction >= 0)
      .sort((a, b) => Math.abs(a - shown.y) - Math.abs(b - shown.y));
    if (passed[0] !== undefined) y = passed[0];
  }
  const command = moveNodeTo(ctx.doc, id, exactPoint({ x: to.x, y }));
  return command ? { command } : null;
}
