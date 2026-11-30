// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { StateHeap } from './min-heap';
import type { UsedSegment } from './route-usage';

/**
 * A*-søgningen bag linjeføringen med rette vinkler, på et gitter af linjer
 * langs forhindringernes kanter (med sikkerhedsafstand).
 *
 * Gitteret bygges kun af forhindringerne i et udsnit (`bounds`) omkring
 * forbindelsens ender, og punkter uden for udsnittet er spærrede. Alle
 * forhindringer der rører udsnittet er med, så vejen kan ikke gå gennem en
 * node; og resultatet afhænger kun af det, der ligger i udsnittet.
 *
 * Tilstanden er (gitterpunkt, retning); bogføringen ligger i typede arrays,
 * og spærringer og brug pr. gitterstykke beregnes kun én gang.
 */

export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface Port {
  readonly side: Side;
  readonly point: Point;
  /** Punktet uden for nodens sikkerhedsafstand, hvor gitteret begynder. */
  readonly stub: Point;
}

/** Afstand fra nodernes kanter til linjerne omkring dem. */
export const CLEARANCE = 24;
const BEND = 30;
const SHARED = 0.6;

export const OUT: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const DIR_INDEX: Record<Side, number> = { top: 0, right: 1, bottom: 2, left: 3 };
const INWARD: Record<Side, number> = { top: 2, right: 3, bottom: 0, left: 1 };

const strictlyInside = (r: Rect, x: number, y: number) =>
  x > r.x - CLEARANCE + 0.01 &&
  x < r.x + r.width + CLEARANCE - 0.01 &&
  y > r.y - CLEARANCE + 0.01 &&
  y < r.y + r.height + CLEARANCE - 0.01;

const within = (r: Rect, x: number, y: number) =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** Sorterede, unikke gitterlinjer plus midterlinjer mellem nabolinjer med plads imellem. */
function gridLines(values: Set<number>): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1] ?? 0;
    const b = sorted[i] ?? 0;
    if (b - a > CLEARANCE) values.add((a + b) / 2);
  }
  return [...values].sort((a, b) => a - b);
}

/** Gitteret i et udsnit: linjer, spærrede punkter og stykker, og brug pr. stykke. */
class Grid {
  readonly X: number[];
  readonly Y: number[];
  private readonly points: Int8Array;
  /** Stykket fra (i, j) mod højre (index 0) eller nedad (index 1); -1 = ikke beregnet. */
  private readonly segments: Int8Array;
  /** Hvor mange forbindelser der allerede bruger hvert stykke (samme opdeling som segments). */
  readonly shared: Float64Array;

  constructor(
    private readonly obstacles: readonly Rect[],
    private readonly bounds: Rect,
    ports: readonly Port[],
    used: readonly UsedSegment[],
  ) {
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (const r of obstacles) {
      xs.add(r.x - CLEARANCE);
      xs.add(r.x + r.width + CLEARANCE);
      ys.add(r.y - CLEARANCE);
      ys.add(r.y + r.height + CLEARANCE);
    }
    for (const p of ports) {
      xs.add(p.stub.x);
      ys.add(p.stub.y);
    }
    this.X = gridLines(xs);
    this.Y = gridLines(ys);
    const n = this.X.length * this.Y.length;
    this.points = new Int8Array(n).fill(-1);
    this.segments = new Int8Array(2 * n).fill(-1);
    this.shared = new Float64Array(2 * n);
    this.markUsed(used);
  }

  /** Brugte stykker tæller kun, hvor de præcis er et stykke mellem to nabopunkter i gitteret. */
  private markUsed(used: readonly UsedSegment[]) {
    const xi = new Map(this.X.map((v, i) => [v, i]));
    const yi = new Map(this.Y.map((v, j) => [v, j]));
    for (const { a, b, count } of used) {
      const i = xi.get(a.x);
      const j = yi.get(a.y);
      const ni = xi.get(b.x);
      const nj = yi.get(b.y);
      if (i === undefined || j === undefined || ni === undefined || nj === undefined) continue;
      if (Math.abs(i - ni) + Math.abs(j - nj) !== 1) continue;
      this.shared[this.segmentIndex(i, j, ni, nj)] = count;
    }
  }

  blocked(i: number, j: number): boolean {
    const k = i * this.Y.length + j;
    let value = this.points[k] ?? -1;
    if (value < 0) {
      const x = this.X[i] ?? 0;
      const y = this.Y[j] ?? 0;
      value =
        !within(this.bounds, x, y) || this.obstacles.some((r) => strictlyInside(r, x, y)) ? 1 : 0;
      this.points[k] = value;
    }
    return value === 1;
  }

  /** Stykket mellem to nabopunkter: spærret, hvis midten ligger i en forhindring. */
  segmentBlocked(i: number, j: number, ni: number, nj: number): boolean {
    const k = this.segmentIndex(i, j, ni, nj);
    let value = this.segments[k] ?? -1;
    if (value < 0) {
      const x = ((this.X[i] ?? 0) + (this.X[ni] ?? 0)) / 2;
      const y = ((this.Y[j] ?? 0) + (this.Y[nj] ?? 0)) / 2;
      value = this.obstacles.some((r) => strictlyInside(r, x, y)) ? 1 : 0;
      this.segments[k] = value;
    }
    return value === 1;
  }

  /** Hvor mange andre forbindelser der allerede bruger stykket. */
  usageOf(i: number, j: number, ni: number, nj: number): number {
    return this.shared[this.segmentIndex(i, j, ni, nj)] ?? 0;
  }

  private segmentIndex(i: number, j: number, ni: number, nj: number): number {
    const i0 = Math.min(i, ni);
    const j0 = Math.min(j, nj);
    return 2 * (i0 * this.Y.length + j0) + (j === nj ? 0 : 1);
  }
}

export interface SearchResult {
  readonly points: Point[];
  readonly start: Port;
  readonly goal: Port;
}

/**
 * Finder den billigste vej fra et af kildens tilslutningspunkter til et af
 * målets inden for `bounds`: længde plus en straf pr. knæk og pr. stykke der
 * allerede bruges af en anden forbindelse. Returnerer null, hvis der ingen er.
 */
export function search(
  obstacles: readonly Rect[],
  bounds: Rect,
  starts: readonly Port[],
  goals: readonly Port[],
  used: readonly UsedSegment[],
): SearchResult | null {
  const grid = new Grid(obstacles, bounds, [...starts, ...goals], used);
  const { X, Y } = grid;
  const rows = Y.length;
  const xi = new Map(X.map((v, i) => [v, i]));
  const yi = new Map(Y.map((v, i) => [v, i]));
  const goalAt = new Map<number, Port[]>();
  for (const g of goals) {
    const key = (xi.get(g.stub.x) ?? 0) * rows + (yi.get(g.stub.y) ?? 0);
    goalAt.set(key, [...(goalAt.get(key) ?? []), g]);
  }
  const gx = goals.map((g) => g.stub.x);
  const gy = goals.map((g) => g.stub.y);
  const heuristic = (i: number, j: number) => {
    const x = X[i] ?? 0;
    const y = Y[j] ?? 0;
    let h = Infinity;
    for (let g = 0; g < gx.length; g++) {
      const v = Math.abs(x - (gx[g] ?? 0)) + Math.abs(y - (gy[g] ?? 0));
      if (v < h) h = v;
    }
    return h;
  };
  const columns = X.length;
  const states = columns * rows * 4;
  const best = new Float64Array(states).fill(Infinity);
  const previous = new Int32Array(states).fill(-1);
  const startOf = new Map<number, Port>();
  const heap = new StateHeap();
  for (const s of starts) {
    const i = xi.get(s.stub.x);
    const j = yi.get(s.stub.y);
    if (i === undefined || j === undefined || grid.blocked(i, j)) continue;
    const k = (i * rows + j) * 4 + DIR_INDEX[s.side];
    if ((best[k] ?? Infinity) <= 0) continue;
    best[k] = 0;
    startOf.set(k, s);
    heap.push(heuristic(i, j), k, 0);
  }
  let found: { key: number; goal: Port } | null = null;
  let foundCost = Infinity;
  while (heap.size > 0) {
    const k = heap.pop();
    const cost = heap.cost;
    if (cost > (best[k] ?? Infinity)) continue;
    const cell = k >> 2;
    const i = Math.floor(cell / rows);
    const j = cell - i * rows;
    if (cost + heuristic(i, j) >= foundCost) break;
    const arriving = goalAt.get(cell);
    if (arriving) {
      for (const goal of arriving) {
        // Ankomst skal gå ind i målet (modsat sidens udadgående retning).
        const total = cost + ((k & 3) === INWARD[goal.side] ? 0 : BEND);
        if (total < foundCost) {
          foundCost = total;
          found = { key: k, goal };
        }
      }
    }
    expand(k, i, j, cost);
  }
  return found ? trace(found.key, found.goal) : null;

  function expand(k: number, i: number, j: number, cost: number) {
    const from = k & 3;
    for (let d = 0; d < 4; d++) {
      if (d === (from + 2) % 4) continue;
      const ni = i + (DX[d] ?? 0);
      const nj = j + (DY[d] ?? 0);
      if (ni < 0 || nj < 0 || ni >= columns || nj >= rows || grid.blocked(ni, nj)) continue;
      if (grid.segmentBlocked(i, j, ni, nj)) continue;
      const length = Math.abs((X[ni] ?? 0) - (X[i] ?? 0)) + Math.abs((Y[nj] ?? 0) - (Y[j] ?? 0));
      const shared = grid.usageOf(i, j, ni, nj);
      const next = cost + length * (1 + SHARED * shared) + (d === from ? 0 : BEND);
      const nk = (ni * rows + nj) * 4 + d;
      if (next >= (best[nk] ?? Infinity)) continue;
      best[nk] = next;
      previous[nk] = k;
      heap.push(next + heuristic(ni, nj), nk, next);
    }
  }

  function trace(last: number, goal: Port): SearchResult | null {
    const points: Point[] = [];
    let key = last;
    let start: Port | undefined;
    while (key >= 0) {
      const cell = key >> 2;
      points.push({ x: X[Math.floor(cell / rows)] ?? 0, y: Y[cell % rows] ?? 0 });
      start = startOf.get(key) ?? start;
      key = previous[key] ?? -1;
    }
    points.reverse();
    return start ? { points: [start.point, ...points, goal.point], start, goal } : null;
  }
}
