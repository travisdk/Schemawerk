// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { GRID, rectsOverlap, snap } from './geometry';

/** Mindste luft mellem et nyt element og dem, der står der i forvejen. */
const MARGIN = 12;

type Size = { readonly width: number; readonly height: number };

/** Pladserne på en akse: den ønskede og lige før og efter hvert element, nærmest først. */
function candidates(
  wanted: number,
  length: number,
  spans: readonly (readonly [number, number])[],
): number[] {
  const all = new Set([snap(wanted)]);
  for (const [start, end] of spans) {
    all.add(Math.floor((start - length - MARGIN) / GRID) * GRID);
    all.add(Math.ceil((end + MARGIN) / GRID) * GRID);
  }
  // Står to pladser lige langt væk, vælges den til højre eller nedenfor.
  return [...all].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || b - a);
}

/**
 * Den ledige plads nærmest det ønskede punkt, så et nyt element aldrig lægges oven i et andet. Er
 * punktet ledigt, bruges det (på gitteret). Pladsen kan ligge uden for det synlige udsnit.
 */
export function findFreeSpot(occupied: readonly Rect[], preferred: Point, size: Size): Point {
  const xs = candidates(
    preferred.x,
    size.width,
    occupied.map((r) => [r.x, r.x + r.width] as const),
  );
  const ys = candidates(
    preferred.y,
    size.height,
    occupied.map((r) => [r.y, r.y + r.height] as const),
  );
  let best = { x: snap(preferred.x), y: snap(preferred.y) };
  let distance = Infinity;
  for (const x of xs) {
    const dx = (x - preferred.x) ** 2;
    if (dx >= distance) break;
    const column = occupied.filter(
      (r) => x < r.x + r.width + MARGIN && r.x < x + size.width + MARGIN,
    );
    for (const y of ys) {
      const total = dx + (y - preferred.y) ** 2;
      if (total >= distance) break;
      const rect = { x, y, ...size };
      if (column.some((r) => rectsOverlap(r, rect, MARGIN))) continue;
      best = { x, y };
      distance = total;
      break;
    }
  }
  return best;
}

/**
 * Det der allerede står på lærredet: elementer og beholdere. `within` er de beholdere, det nye skal
 * ligge i (og deres forfædre); dem regnes der ikke som optaget plads.
 */
export function occupiedRects(
  shown: ReadonlyMap<string, Rect & { readonly virtual?: unknown }>,
  within: ReadonlySet<string> = new Set(),
): Rect[] {
  return [...shown].filter(([id, r]) => !within.has(id) && !r.virtual).map(([, r]) => r);
}
