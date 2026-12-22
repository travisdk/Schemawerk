// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EdgeLayout, LayoutResult, Point, Rect } from '@schemawerk/core';
import { distance } from './geometry';
import { crosses, overlapArea } from './label-grid';
import { endBoxes, labelBoxes, linePoints } from './label-placement';
import type { RelationGeometry } from './relations';

/**
 * Målinger af et layouts kvalitet: hvad der gør forbindelser skjulte eller svære at følge.
 * Rammer (elementer der indeholder andre, fx svømmebaner og systemgrænser) er ikke
 * forhindringer; forbindelser må gerne gå hen over dem.
 */
export interface LayoutQuality {
  /** Par af forbindelse og element, hvor forbindelsen går gennem elementet. */
  readonly edgesThroughNodes: number;
  /** Par af forbindelser, der ligger oven i hinanden over mindst `SHARED`. */
  readonly overlappingEdges: number;
  /** Steder hvor to forbindelser krydser hinanden. */
  readonly crossings: number;
  /** Tekster (navne og multipliciteter), der dækker et element, en linje, en ende eller en tekst. */
  readonly labelOverlaps: number;
  /** Par af elementer, der overlapper (rammer og deres indhold tæller ikke). */
  readonly nodeOverlaps: number;
  readonly width: number;
  readonly height: number;
  readonly meanEdgeLength: number;
}

interface Line {
  readonly edge: EdgeLayout;
  readonly segments: readonly (readonly [Point, Point])[];
}

/** Længste fælles stykke (px), før to forbindelser regnes for at ligge oven i hinanden. */
const SHARED = 12;
/** Elementer krympes lidt, så en linje langs kanten ikke regnes som igennem. */
const INSET = 2;

const contains = (outer: Rect, inner: Rect) =>
  outer !== inner &&
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

const shrink = (r: Rect, d: number): Rect => ({
  x: r.x + d,
  y: r.y + d,
  width: Math.max(0, r.width - 2 * d),
  height: Math.max(0, r.height - 2 * d),
});

function linesOf(edges: readonly EdgeLayout[]): Line[] {
  return edges.map((edge) => {
    const points = linePoints(edge.data as unknown as RelationGeometry);
    const segments = points.slice(1).map((b, i) => [points[i] ?? b, b] as const);
    return { edge, segments };
  });
}

const cross = (o: Point, a: Point, b: Point) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Krydser stykkerne hinanden i et punkt inde på begge (ikke i en ende, ikke parallelt)? */
function properlyCross([a, b]: readonly [Point, Point], [c, d]: readonly [Point, Point]): boolean {
  const eps = 1e-6;
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < -eps && d3 * d4 < -eps;
}

/** Hvor langt to stykker ligger oven i hinanden (0 hvis de ikke er på samme linje). */
function sharedLength([a, b]: readonly [Point, Point], [c, d]: readonly [Point, Point]): number {
  const length = distance(a, b);
  if (length < 0.5) return 0;
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const off = (p: Point) => Math.abs((p.x - a.x) * uy - (p.y - a.y) * ux);
  if (off(c) > 1.5 || off(d) > 1.5) return 0;
  const along = (p: Point) => (p.x - a.x) * ux + (p.y - a.y) * uy;
  const lo = Math.max(0, Math.min(along(c), along(d)));
  const hi = Math.min(length, Math.max(along(c), along(d)));
  return Math.max(0, hi - lo);
}

const boxOf = ([a, b]: readonly [Point, Point]): Rect => ({
  x: Math.min(a.x, b.x) - 2,
  y: Math.min(a.y, b.y) - 2,
  width: Math.abs(a.x - b.x) + 4,
  height: Math.abs(a.y - b.y) + 4,
});

/** Krydsninger og fælles stykker mellem alle par af forbindelser. */
function pairs(lines: readonly Line[]): { crossings: number; overlapping: number } {
  let crossings = 0;
  let overlapping = 0;
  const boxes = lines.map((l) => l.segments.map(boxOf));
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      let shared = 0;
      const [li, lj] = [lines[i] as Line, lines[j] as Line];
      li.segments.forEach((s, si) =>
        lj.segments.forEach((t, ti) => {
          if (overlapArea(boxes[i]?.[si] as Rect, boxes[j]?.[ti] as Rect) <= 0) return;
          if (properlyCross(s, t)) crossings++;
          else shared += sharedLength(s, t);
        }),
      );
      if (shared >= SHARED) overlapping++;
    }
  return { crossings, overlapping };
}

/** Tekster der dækker noget: et element, en linje, en ende eller en anden tekst. */
function coveredLabels(
  edges: readonly EdgeLayout[],
  solid: readonly Rect[],
  lines: readonly Line[],
) {
  const labels = labelBoxes(edges);
  const ends = edges.flatMap((e) => endBoxes(e.data as unknown as RelationGeometry));
  return labels.filter(
    ({ box }, i) =>
      solid.some((s) => overlapArea(box, s) > 0) ||
      labels.some((other, j) => j !== i && overlapArea(box, other.box) > 0) ||
      lines.some((l) => l.segments.some(([a, b]) => crosses({ a, b }, box))) ||
      ends.some((end) => overlapArea(box, end) > 0),
  ).length;
}

export function layoutQuality(layout: LayoutResult): LayoutQuality {
  const nodes = [...layout.nodes.values()];
  const frames = new Set(nodes.filter((n) => nodes.some((m) => contains(n, m))).map((n) => n.id));
  const solid = nodes.filter((n) => !frames.has(n.id));
  const edges = [...layout.edges.values()];
  const lines = linesOf(edges);
  let through = 0;
  for (const { edge, segments } of lines)
    for (const node of solid) {
      if (node.id === edge.source || node.id === edge.target) continue;
      const inner = shrink(node, INSET);
      if (segments.some(([a, b]) => crosses({ a, b }, inner))) through++;
    }
  let nodeOverlaps = 0;
  for (let i = 0; i < nodes.length; i++)
    for (const other of nodes.slice(i + 1)) {
      const node = nodes[i] as Rect;
      if (overlapArea(node, other) > 0 && !contains(node, other) && !contains(other, node))
        nodeOverlaps++;
    }
  const { crossings, overlapping } = pairs(lines);
  const length = lines.reduce(
    (sum, l) => sum + l.segments.reduce((s, [a, b]) => s + distance(a, b), 0),
    0,
  );
  const x0 = Math.min(...nodes.map((n) => n.x));
  const y0 = Math.min(...nodes.map((n) => n.y));
  return {
    edgesThroughNodes: through,
    overlappingEdges: overlapping,
    crossings,
    labelOverlaps: coveredLabels(edges, solid, lines),
    nodeOverlaps,
    width: nodes.length ? Math.max(...nodes.map((n) => n.x + n.width)) - x0 : 0,
    height: nodes.length ? Math.max(...nodes.map((n) => n.y + n.height)) - y0 : 0,
    meanEdgeLength: lines.length ? length / lines.length : 0,
  };
}
