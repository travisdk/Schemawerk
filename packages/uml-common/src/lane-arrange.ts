// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, Point } from '@schemawerk/core';
import { snap } from './geometry';
import { flip, flipPoint, laneOf, lanesOf, type LaneAxis, type LaneSpec } from './lane-geometry';

const LANE_GAP = { rows: 64, inLane: 48 } as const;

type Sizes = ReadonlyMap<string, { readonly width: number; readonly height: number }>;

interface Grid {
  readonly sizes: Sizes;
  readonly layered: ReadonlyMap<string, Point>;
  /** Hver række (lag) i det lagdelte layout: hvor den begynder, og hvor høj den er. */
  readonly rows: ReadonlyMap<number, { readonly top: number; readonly height: number }>;
}

function rowsOf(
  flow: readonly DiagramNode[],
  layered: Grid['layered'],
  sizes: Sizes,
): Grid['rows'] {
  const heights = new Map<number, number>();
  for (const n of flow) {
    const y = layered.get(n.id)?.y ?? 0;
    heights.set(y, Math.max(heights.get(y) ?? 0, sizes.get(n.id)?.height ?? 0));
  }
  const rows = new Map<number, { top: number; height: number }>();
  let top = 0;
  for (const y of [...new Set([...layered.values()].map((p) => p.y))].sort((a, b) => a - b)) {
    const height = heights.get(y) ?? 0;
    rows.set(y, { top, height });
    top += height + LANE_GAP.rows;
  }
  return rows;
}

const widthOf = (grid: Grid, ns: readonly DiagramNode[]) =>
  ns.reduce((sum, n) => sum + (grid.sizes.get(n.id)?.width ?? 0), 0) +
  LANE_GAP.inLane * (ns.length - 1);

/** Elementerne i striben efter række, og stribens bredde (den bredeste række bestemmer). */
function stripe(spec: LaneSpec, grid: Grid, members: readonly DiagramNode[]) {
  const byRow = new Map<number, DiagramNode[]>();
  for (const n of members) {
    const r = grid.layered.get(n.id)?.y ?? 0;
    byRow.set(r, [...(byRow.get(r) ?? []), n]);
  }
  const widths = [...byRow.values()].map((ns) => widthOf(grid, ns));
  const { emptyWidth, padding } = spec.style;
  return { byRow, inner: Math.max(emptyWidth - 2 * padding, ...widths) };
}

/** Placerer én stribe fra `x`; hver række står midt i striben. Returnerer stribens samlede bredde. */
function placeStripe(
  spec: LaneSpec,
  grid: Grid,
  members: readonly DiagramNode[],
  x: number,
  place: (id: string, at: Point) => void,
): number {
  const { padding } = spec.style;
  const { byRow, inner } = stripe(spec, grid, members);
  const center = (n: DiagramNode) => grid.layered.get(n.id)?.x ?? 0;
  for (const [r, ns] of byRow) {
    let cx = x + padding + (inner - widthOf(grid, ns)) / 2;
    const row = grid.rows.get(r) ?? { top: 0, height: 0 };
    for (const n of [...ns].sort((a, b) => center(a) - center(b))) {
      const size = grid.sizes.get(n.id);
      if (!size) continue;
      place(n.id, { x: snap(cx), y: snap(row.top + (row.height - size.height) / 2) });
      cx += size.width + LANE_GAP.inLane;
    }
  }
  return inner + 2 * padding;
}

/**
 * Automatisk placering med baner: forløbets lag bevares, og hver bane får sin egen stribe.
 * `layered` er det lagdelte layout i banernes retning (spejlet ved vandrette baner), og
 * resultatet er spejlet tilbage.
 */
export function arrangeInLanes(
  spec: LaneSpec,
  doc: DiagramDocument,
  layered: ReadonlyMap<string, Point>,
  axis: LaneAxis,
): Map<string, Point> {
  const flow = doc.nodes.filter((n) => n.type !== spec.laneType);
  const sizes = new Map(
    flow.map((n) => {
      const s = spec.size(n);
      return [n.id, flip(axis, { x: 0, y: 0, width: s.width, height: s.height })];
    }),
  );
  const grid: Grid = { sizes, layered, rows: rowsOf(flow, layered, sizes) };
  const lanes = lanesOf(spec, doc);
  const known = new Set(lanes.map((l) => l.id));
  const positions = new Map<string, Point>();
  const place = (id: string, at: Point) => void positions.set(id, flipPoint(axis, at));
  const { padding, title } = spec.style;
  let x = 0;
  for (const column of [...known, null]) {
    const members = flow.filter(
      (n) => laneOf(n) === column || (column === null && !known.has(laneOf(n) ?? '')),
    );
    if (members.length === 0 && column === null) continue;
    const width = placeStripe(spec, grid, members, x, place);
    if (column) place(column, { x: snap(x), y: snap(-padding - title) });
    x += width;
  }
  return positions;
}
