// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';
import { add, center, direction, round2 } from './geometry';
import type { DiagramEdge } from '@schemawerk/core';
import {
  exitPoint,
  finish,
  type Outline,
  type RelationGeometry,
  type RelationLabels,
  type RelationStyle,
} from './relations';

/** Løkker: den frie side af en node og en kurve ud af den. */

/** Den side af en node en løkke går ud af. */
export type LoopSide = 'top' | 'right' | 'bottom' | 'left';

const LOOP_NORMAL: Record<LoopSide, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

/**
 * Den side af noden der er længst fra alle naboerne (målt i vinkel). Ved lige langt vælges den første
 * i rækken top, højre, bund, venstre.
 */
export function freeLoopSide(node: Outline, partners: readonly Point[]): LoopSide {
  const from = center(node);
  const dirs = partners.map((p) => direction(from, p));
  let best: LoopSide = 'top';
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const n = LOOP_NORMAL[side];
    const score = dirs.reduce(
      (min, d) => Math.min(min, 1 - (n.x * d.x + n.y * d.y)),
      Number.POSITIVE_INFINITY,
    );
    if (score > bestScore + 1e-9) {
      best = side;
      bestScore = score;
    }
  }
  return best;
}

/**
 * En løkke ud af den valgte side: to fæster på siden, en kurve ud fra siden `size` pixels og tilbage.
 * Pilespidsen ender på noden fra den side, og navnet står midt i kurvens top.
 */
export function routeLoop(
  node: Outline,
  side: LoopSide,
  style: RelationStyle,
  labels: RelationLabels,
  size: number,
): RelationGeometry {
  const c = center(node);
  const n = LOOP_NORMAL[side];
  const t = { x: -n.y, y: n.x };
  const span = n.y !== 0 ? node.width : node.height;
  // Et punkt på den valgte side, spredt langs siden: strålen fra midten rammer netop der.
  const half = n.y !== 0 ? node.height / 2 : node.width / 2;
  const onSide = (k: number) => add(add(c, n, half), t, k * span);
  const start = exitPoint(node, c, onSide(-0.3));
  const end = exitPoint(node, c, onSide(0.3));
  const c1 = add(start, n, size);
  const c2 = add(end, n, size);
  const apex = {
    x: (start.x + 3 * c1.x + 3 * c2.x + end.x) / 8,
    y: (start.y + 3 * c1.y + 3 * c2.y + end.y) / 8,
  };
  return finish(
    style,
    labels,
    start,
    end,
    (a, b) =>
      `M ${round2(a.x)} ${round2(a.y)} C ${round2(c1.x)} ${round2(c1.y)} ${round2(c2.x)} ${round2(c2.y)} ${round2(b.x)} ${round2(b.y)}`,
    direction(c1, start),
    direction(c2, end),
    { point: apex },
  );
}

/** Den frie side for hver node, regnet ud fra de andre forbindelser. */
export function freeLoopSides(
  edges: readonly DiagramEdge[],
  outlines: ReadonlyMap<string, Outline>,
): Map<string, LoopSide> {
  const partners = new Map<string, Point[]>();
  for (const e of edges) {
    if (e.source === e.target) continue;
    for (const [from, to] of [
      [e.source, e.target],
      [e.target, e.source],
    ] as const) {
      const other = outlines.get(to);
      if (other) partners.set(from, [...(partners.get(from) ?? []), center(other)]);
    }
  }
  return new Map(
    [...outlines].map(([id, outline]) => [id, freeLoopSide(outline, partners.get(id) ?? [])]),
  );
}
