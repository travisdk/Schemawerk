// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { distance } from './geometry';
import { crosses } from './label-grid';

/**
 * Omveje for lige linjer: korteste vej af lige stykker mellem hjørnerne på elementerne (med lidt
 * luft omkring), fundet med Dijkstra i synlighedsgrafen.
 */

/** Hvad et knæk koster i længde, så omveje med få knæk foretrækkes. */
const BEND = 24;

export const grow = (r: Rect, d: number): Rect => ({
  x: r.x - d,
  y: r.y - d,
  width: r.width + 2 * d,
  height: r.height + 2 * d,
});

const strictlyInside = (p: Point, r: Rect) =>
  p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height;

/** Om stykket fra a til b går ind i et af rektanglerne (hurtig afvisning på omsluttende kasser). */
function blockedBy(solid: readonly Rect[]) {
  return (a: Point, b: Point) => {
    const [x0, x1] = a.x < b.x ? [a.x, b.x] : [b.x, a.x];
    const [y0, y1] = a.y < b.y ? [a.y, b.y] : [b.y, a.y];
    return solid.some(
      (r) =>
        x1 > r.x && x0 < r.x + r.width && y1 > r.y && y0 < r.y + r.height && crosses({ a, b }, r),
    );
  };
}

function cornersOutside(walls: readonly Rect[]): Point[] {
  const corners = walls.flatMap((r) => [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y },
    { x: r.x, y: r.y + r.height },
    { x: r.x + r.width, y: r.y + r.height },
  ]);
  return corners.filter((p) => !walls.some((r) => strictlyInside(p, r)));
}

/** Korteste vej af lige stykker mellem hjørnerne (A* i synlighedsgrafen), eller null. */
export function detour(
  from: Point,
  to: Point,
  obstacles: readonly Rect[],
  clear: number,
): Point[] | null {
  const walls = obstacles.map((r) => grow(r, clear));
  const blocked = blockedBy(walls.map((r) => grow(r, -1)));
  const points = [from, ...cornersOutside(walls), to];
  const goal = points.length - 1;
  const n = points.length;
  const dist = new Float64Array(n).fill(Infinity);
  const rest = points.map((p) => distance(p, to));
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++)
      if (!done[i] && dist[i] !== Infinity)
        if (
          u < 0 ||
          (dist[i] as number) + (rest[i] as number) < (dist[u] as number) + (rest[u] as number)
        )
          u = i;
    if (u < 0) return null;
    if (u === goal) break;
    done[u] = 1;
    const pu = points[u] as Point;
    for (let v = 0; v < n; v++) {
      if (done[v]) continue;
      const cost = (dist[u] as number) + distance(pu, points[v] as Point) + (u === 0 ? 0 : BEND);
      if (cost < (dist[v] as number) && !blocked(pu, points[v] as Point))
        [dist[v], prev[v]] = [cost, u];
    }
  }
  const path: Point[] = [];
  for (let i = goal; i >= 0; i = prev[i] as number) path.unshift(points[i] as Point);
  return path;
}

/** Højst så mange gange udvides mængden af elementer, omvejen skal uden om. */
const ROUNDS = 8;

/** Elementerne (med luft) som stykket fra a til b går igennem, i fast rækkefølge. */
export type Blockers = (a: Point, b: Point) => readonly Rect[];

/**
 * Omvej uden om elementerne, men regnet på få: først dem, den direkte linje rammer; rammer
 * omvejen et andet, tages det med, og der regnes igen. Så bliver grafen lille, også i store
 * diagrammer, hvor de fleste elementer ikke ligger i vejen.
 */
export function detourAround(
  from: Point,
  to: Point,
  blockers: Blockers,
  clear: number,
): Point[] | null {
  const chosen = new Set(blockers(from, to));
  for (let round = 0; round < ROUNDS; round++) {
    const path = detour(from, to, [...chosen], clear);
    if (!path) return null;
    const missed = path
      .slice(1)
      .flatMap((p, i) => blockers(path[i] as Point, p))
      .filter((r) => !chosen.has(r));
    if (missed.length === 0) return path;
    for (const r of missed) chosen.add(r);
  }
  return null;
}
