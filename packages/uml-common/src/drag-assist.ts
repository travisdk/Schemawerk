// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DragAssist, DragGuide, EditorContext, Point } from '@schemawerk/core';
import { exactPoint } from './freeform';
import { snap } from './geometry';

/** Hvor tæt (i diagrammets pixels) en kant eller midte skal være for at blive trukket på plads. */
export const SNAP_DISTANCE = 6;

/** Et sted på den trukne node, der skal ligge på en bestemt linje: `offset` fra nodens øverste kant. */
export interface RowTarget {
  readonly offset: number;
  readonly at: number;
  /** Vandret udstrækning af den anden ende, så hjælpelinjen når over til den. */
  readonly span: readonly [number, number];
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

type Axis = 'x' | 'y';

const stops = (box: Box, axis: Axis): number[] => {
  const [start, size] = axis === 'x' ? [box.x, box.width] : [box.y, box.height];
  return [start, start + size / 2, start + size];
};

/** Den mindste justering (højst SNAP_DISTANCE) der lægger en kant eller midte på en andens. */
function nearest(moving: Box, others: readonly Box[], axis: Axis): number | null {
  let best: number | null = null;
  for (const other of others)
    for (const target of stops(other, axis))
      for (const mine of stops(moving, axis)) {
        const delta = target - mine;
        if (Math.abs(delta) <= SNAP_DISTANCE && (best === null || Math.abs(delta) < Math.abs(best)))
          best = delta;
      }
  return best;
}

/** Hjælpelinjer for hver kant/midte hvor den trukne node nu ligger på linje med en anden. */
function guidesFor(moving: Box, others: readonly Box[], axis: Axis): DragGuide[] {
  const guides: DragGuide[] = [];
  const cross: Axis = axis === 'x' ? 'y' : 'x';
  for (const mine of stops(moving, axis)) {
    const hit = others.filter((o) => stops(o, axis).some((s) => Math.abs(s - mine) < 0.01));
    if (hit.length === 0) continue;
    const spans = [moving, ...hit].map((b) => {
      const [start, size] = cross === 'x' ? [b.x, b.width] : [b.y, b.height];
      return [start, start + size] as const;
    });
    guides.push({
      axis,
      at: mine,
      from: Math.min(...spans.map((s) => s[0])),
      to: Math.max(...spans.map((s) => s[1])),
    });
  }
  return guides;
}

/** En række der er koblet til en relation, og som kan lægges på linje med den anden ende. */
function rowShift(raw: Point, targets: readonly RowTarget[]): RowTarget | null {
  let best: RowTarget | null = null;
  let bestDelta = Infinity;
  for (const target of targets) {
    const delta = Math.abs(target.at - (raw.y + target.offset));
    if (delta <= SNAP_DISTANCE && delta < bestDelta) {
      best = target;
      bestDelta = delta;
    }
  }
  return best;
}

/**
 * Den endelige position for en trukket node: rækker på linje, ellers kanter og midter på linje med
 * andre elementer, ellers gitteret. Hver akse afgøres for sig.
 */
export function assistDrag(
  ctx: EditorContext,
  nodeId: string,
  raw: Point,
  options: { readonly alt: boolean },
  rows: readonly RowTarget[] = [],
): DragAssist {
  const shown = ctx.layout.nodes.get(nodeId);
  if (!shown) return { position: exactPoint({ x: snap(raw.x), y: snap(raw.y) }), guides: [] };
  const others = [...ctx.layout.nodes.values()].filter((n) => n.id !== nodeId);
  const size = { width: shown.width, height: shown.height };
  const guides: DragGuide[] = [];
  let { x, y } = { x: snap(raw.x), y: snap(raw.y) };
  if (!options.alt) {
    const dx = nearest({ ...raw, ...size }, others, 'x');
    if (dx !== null) x = Math.round(raw.x + dx);
    const row = rowShift(raw, rows);
    const dy = row ? null : nearest({ ...raw, ...size }, others, 'y');
    if (row) {
      y = Math.round(row.at - row.offset);
      guides.push({
        axis: 'y',
        at: row.at,
        from: Math.min(x, row.span[0]),
        to: Math.max(x + size.width, row.span[1]),
      });
    } else if (dy !== null) y = Math.round(raw.y + dy);
    const final = { x, y, ...size };
    if (dx !== null) guides.push(...guidesFor(final, others, 'x'));
    if (dy !== null) guides.push(...guidesFor(final, others, 'y'));
  }
  return { position: exactPoint({ x, y }), guides };
}
