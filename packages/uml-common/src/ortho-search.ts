// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { StateHeap } from './min-heap';
import { Grid, type GridLines } from './ortho-grid';
import type { Port, Side } from './ortho-geometry';
import type { UsedSegment } from './route-usage';

/**
 * A*-søgningen bag linjeføringen med rette vinkler, på gitteret i et udsnit
 * omkring forbindelsens ender (se ortho-grid.ts). Alle forhindringer der
 * rører udsnittet er med, så vejen kan ikke gå gennem en node, og resultatet
 * afhænger kun af det, der ligger i udsnittet.
 *
 * Tilstanden er (gitterpunkt, retning), kodet som ét heltal; prisen er
 * længde plus en straf pr. knæk og pr. stykke der allerede bruges af en
 * anden forbindelse.
 */

export { CLEARANCE, OUT, type Port, type Side } from './ortho-geometry';

const BEND = 30;
const SHARED = 0.6;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const DIR_INDEX: Record<Side, number> = { top: 0, right: 1, bottom: 2, left: 3 };
const INWARD: Record<Side, number> = { top: 2, right: 3, bottom: 0, left: 1 };

export interface SearchResult {
  readonly points: Point[];
  readonly start: Port;
  readonly goal: Port;
}

class AStar {
  private readonly rows: number;
  private readonly columns: number;
  private readonly xi: Map<number, number>;
  private readonly yi: Map<number, number>;
  private readonly best: Float64Array;
  private readonly previous: Int32Array;
  private readonly startOf = new Map<number, Port>();
  private readonly goalAt = new Map<number, Port[]>();
  private readonly gx: number[];
  private readonly gy: number[];
  private readonly heap = new StateHeap();
  private found: { key: number; goal: Port } | null = null;
  private foundCost = Infinity;

  constructor(
    private readonly grid: Grid,
    private readonly starts: readonly Port[],
    goals: readonly Port[],
  ) {
    this.rows = grid.Y.length;
    this.columns = grid.X.length;
    this.xi = new Map(grid.X.map((v, i) => [v, i]));
    this.yi = new Map(grid.Y.map((v, j) => [v, j]));
    const states = this.columns * this.rows * 4;
    this.best = new Float64Array(states).fill(Infinity);
    this.previous = new Int32Array(states).fill(-1);
    for (const g of goals) {
      const cell = (this.xi.get(g.stub.x) ?? 0) * this.rows + (this.yi.get(g.stub.y) ?? 0);
      this.goalAt.set(cell, [...(this.goalAt.get(cell) ?? []), g]);
    }
    this.gx = goals.map((g) => g.stub.x);
    this.gy = goals.map((g) => g.stub.y);
  }

  run(): SearchResult | null {
    this.seed();
    const { heap, best, rows } = this;
    while (heap.size > 0) {
      const k = heap.pop();
      const cost = heap.cost;
      if (cost > (best[k] ?? Infinity)) continue;
      const cell = k >> 2;
      const i = Math.floor(cell / rows);
      const j = cell - i * rows;
      if (cost + this.heuristic(i, j) >= this.foundCost) break;
      this.arrive(k, cell, cost);
      this.expand(k, i, j, cost);
    }
    return this.found ? this.trace(this.found.key, this.found.goal) : null;
  }

  /** Mindste Manhattan-afstand til et af målene. */
  private heuristic(i: number, j: number): number {
    const x = this.grid.X[i] ?? 0;
    const y = this.grid.Y[j] ?? 0;
    let h = Infinity;
    for (let g = 0; g < this.gx.length; g++) {
      const v = Math.abs(x - (this.gx[g] ?? 0)) + Math.abs(y - (this.gy[g] ?? 0));
      if (v < h) h = v;
    }
    return h;
  }

  private seed() {
    for (const s of this.starts) {
      const i = this.xi.get(s.stub.x);
      const j = this.yi.get(s.stub.y);
      if (i === undefined || j === undefined || this.grid.blocked(i, j)) continue;
      const k = (i * this.rows + j) * 4 + DIR_INDEX[s.side];
      if ((this.best[k] ?? Infinity) <= 0) continue;
      this.best[k] = 0;
      this.startOf.set(k, s);
      this.heap.push(this.heuristic(i, j), k, 0);
    }
  }

  /** Står tilstanden ved et mål? Ankomst skal gå ind i målet, ellers koster det et knæk. */
  private arrive(k: number, cell: number, cost: number) {
    for (const goal of this.goalAt.get(cell) ?? []) {
      const total = cost + ((k & 3) === INWARD[goal.side] ? 0 : BEND);
      if (total < this.foundCost) {
        this.foundCost = total;
        this.found = { key: k, goal };
      }
    }
  }

  private expand(k: number, i: number, j: number, cost: number) {
    const { grid, rows } = this;
    const from = k & 3;
    for (let d = 0; d < 4; d++) {
      const ni = i + (DX[d] ?? 0);
      const nj = j + (DY[d] ?? 0);
      if (d === (from + 2) % 4 || !this.open(i, j, ni, nj)) continue;
      const length =
        Math.abs((grid.X[ni] ?? 0) - (grid.X[i] ?? 0)) +
        Math.abs((grid.Y[nj] ?? 0) - (grid.Y[j] ?? 0));
      const shared = grid.usageOf(i, j, ni, nj);
      const next = cost + length * (1 + SHARED * shared) + (d === from ? 0 : BEND);
      const nk = (ni * rows + nj) * 4 + d;
      if (next >= (this.best[nk] ?? Infinity)) continue;
      this.best[nk] = next;
      this.previous[nk] = k;
      this.heap.push(next + this.heuristic(ni, nj), nk, next);
    }
  }

  /** Kan man gå fra (i, j) til nabopunktet (ni, nj)? */
  private open(i: number, j: number, ni: number, nj: number): boolean {
    if (ni < 0 || nj < 0 || ni >= this.columns || nj >= this.rows) return false;
    return !this.grid.blocked(ni, nj) && !this.grid.segmentBlocked(i, j, ni, nj);
  }

  private trace(last: number, goal: Port): SearchResult | null {
    const { X, Y } = this.grid;
    const points: Point[] = [];
    let key = last;
    let start: Port | undefined;
    while (key >= 0) {
      const cell = key >> 2;
      points.push({ x: X[Math.floor(cell / this.rows)] ?? 0, y: Y[cell % this.rows] ?? 0 });
      start = this.startOf.get(key) ?? start;
      key = this.previous[key] ?? -1;
    }
    points.reverse();
    return start ? { points: [start.point, ...points, goal.point], start, goal } : null;
  }
}

/**
 * Finder den billigste vej fra et af kildens tilslutningspunkter til et af
 * målets inden for `bounds`, på gitteret `lines` (se gridLinesFor).
 * Returnerer null, hvis der ingen er.
 */
export function search(
  obstacles: readonly Rect[],
  bounds: Rect,
  lines: GridLines,
  starts: readonly Port[],
  goals: readonly Port[],
  used: readonly UsedSegment[],
): SearchResult | null {
  const grid = new Grid(obstacles, bounds, lines, used);
  return new AStar(grid, starts, goals).run();
}
