// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { CLEARANCE, type Port } from './ortho-geometry';
import type { UsedSegment } from './route-usage';

/**
 * Gitteret for A*-søgningen: linjer langs forhindringernes kanter (med
 * sikkerhedsafstand) og midt imellem dem, kun for forhindringerne i et
 * udsnit. Punkter uden for udsnittet er spærrede. Spærringer beregnes først,
 * når søgningen spørger, og huskes i typede arrays.
 */

// Lokal kopi: en importeret binding kan være et egenskabsopslag (fx under vitest), og
// værdien bruges i søgningens inderste løkke.
const PAD = CLEARANCE;

const strictlyInside = (r: Rect, x: number, y: number) =>
  x > r.x - PAD + 0.01 &&
  x < r.x + r.width + PAD - 0.01 &&
  y > r.y - PAD + 0.01 &&
  y < r.y + r.height + PAD - 0.01;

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

/** Gitterets linjer og opslag fra koordinat til linjenummer. */
export interface GridLines {
  readonly X: readonly number[];
  readonly Y: readonly number[];
  readonly xi: ReadonlyMap<number, number>;
  readonly yi: ReadonlyMap<number, number>;
}

/** Linjerne for forhindringerne og tilslutningspunkterne (deres punkter uden for sikkerhedsafstanden). */
export function gridLinesFor(obstacles: readonly Rect[], ports: readonly Port[]): GridLines {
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
  const X = gridLines(xs);
  const Y = gridLines(ys);
  return { X, Y, xi: new Map(X.map((v, i) => [v, i])), yi: new Map(Y.map((v, j) => [v, j])) };
}

/**
 * Er stykket præcis et stykke mellem to nabopunkter i gitteret? Kun sådanne
 * brugte stykker kan påvirke søgningen.
 */
export function isGridSegment(lines: GridLines, a: Point, b: Point): boolean {
  const i = lines.xi.get(a.x);
  const j = lines.yi.get(a.y);
  const ni = lines.xi.get(b.x);
  const nj = lines.yi.get(b.y);
  if (i === undefined || j === undefined || ni === undefined || nj === undefined) return false;
  return Math.abs(i - ni) + Math.abs(j - nj) === 1;
}

/** Gitteret i et udsnit: linjer, spærrede punkter og stykker, og brug pr. stykke. */
export class Grid {
  readonly X: readonly number[];
  readonly Y: readonly number[];
  private readonly points: Int8Array;
  /** Stykket fra (i, j) mod højre (index 0) eller nedad (index 1); -1 = ikke beregnet. */
  private readonly segments: Int8Array;
  /** Hvor mange forbindelser der allerede bruger hvert stykke (samme opdeling som segments). */
  readonly shared: Float64Array;

  constructor(
    private readonly obstacles: readonly Rect[],
    private readonly bounds: Rect,
    lines: GridLines,
    used: readonly UsedSegment[],
  ) {
    this.X = lines.X;
    this.Y = lines.Y;
    const n = this.X.length * this.Y.length;
    this.points = new Int8Array(n).fill(-1);
    this.segments = new Int8Array(2 * n).fill(-1);
    this.shared = new Float64Array(2 * n);
    for (const { a, b, count } of used) {
      if (!isGridSegment(lines, a, b)) continue;
      const i = lines.xi.get(a.x) ?? 0;
      const j = lines.yi.get(a.y) ?? 0;
      this.shared[this.segmentIndex(i, j, lines.xi.get(b.x) ?? 0, lines.yi.get(b.y) ?? 0)] = count;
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
