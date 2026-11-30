// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { Hasher } from './route-cache';

/** Et gitterstykke en lagt forbindelse bruger, og hvor mange der bruger det. */
export interface UsedSegment {
  readonly a: Point;
  readonly b: Point;
  readonly count: number;
}

interface Entry {
  readonly a: Point;
  readonly b: Point;
  count: number;
  /** Hash af endepunkterne (antallet blandes i ved forespørgslen). */
  readonly h1: number;
  readonly h2: number;
}

/** Første plads i den sorterede liste hvor værdien er mindst `target`. */
function lowerBound(values: readonly number[], target: number): number {
  let lo = 0;
  let hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((values[mid] ?? 0) < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Stykkerne på én linje, sorteret efter start; `longest` begrænser søgningen bagud. */
interface Line {
  readonly starts: number[];
  readonly entries: Entry[];
  longest: number;
}

const startOf = (e: Entry) => (e.a.y === e.b.y ? e.a.x : e.a.y);
const endOf = (e: Entry) => (e.a.y === e.b.y ? e.b.x : e.b.y);

/** Stykker på samme linje (fast y for vandrette, fast x for lodrette), sorteret efter start. */
class Lines {
  private readonly byCoordinate = new Map<number, Line>();
  private readonly sorted: number[] = [];

  find(line: number, from: number, to: number): Entry | undefined {
    const l = this.byCoordinate.get(line);
    if (!l) return undefined;
    for (let i = lowerBound(l.starts, from); i < l.starts.length && l.starts[i] === from; i++) {
      const entry = l.entries[i];
      if (entry && endOf(entry) === to) return entry;
    }
    return undefined;
  }

  insert(line: number, entry: Entry): void {
    let l = this.byCoordinate.get(line);
    if (!l) {
      l = { starts: [], entries: [], longest: 0 };
      this.byCoordinate.set(line, l);
      this.sorted.splice(lowerBound(this.sorted, line), 0, line);
    }
    const start = startOf(entry);
    const at = lowerBound(l.starts, start);
    l.starts.splice(at, 0, start);
    l.entries.splice(at, 0, entry);
    l.longest = Math.max(l.longest, endOf(entry) - start);
  }

  /** Alle stykker på linjer i [lo, hi], hvis udstrækning rører [from, to]. */
  collect(lo: number, hi: number, from: number, to: number, visit: (e: Entry) => void): void {
    const lines = this.sorted;
    for (let index = lowerBound(lines, lo); index < lines.length; index++) {
      const coordinate = lines[index] ?? Infinity;
      if (coordinate > hi) break;
      const l = this.byCoordinate.get(coordinate);
      if (!l) continue;
      for (let i = lowerBound(l.starts, from - l.longest); i < l.starts.length; i++) {
        if ((l.starts[i] ?? Infinity) > to) break;
        const entry = l.entries[i];
        if (entry && endOf(entry) >= from) visit(entry);
      }
    }
  }
}

/**
 * Gitterstykker der allerede bruges af lagte forbindelser, ordnet efter
 * linje, så en søgning hurtigt kan hente de stykker der ligger i dens udsnit.
 * Stykker der hverken er vandrette eller lodrette (en nødløsning uden vej),
 * kan aldrig være et stykke i gitteret og gemmes ikke.
 */
export class SegmentUsage {
  private readonly horizontal = new Lines();
  private readonly vertical = new Lines();

  add(a: Point, b: Point): void {
    const [p, q] = a.x < b.x || (a.x === b.x && a.y < b.y) ? [a, b] : [b, a];
    const flat = p.y === q.y;
    if (!flat && p.x !== q.x) return;
    const lines = flat ? this.horizontal : this.vertical;
    const line = flat ? p.y : p.x;
    const from = flat ? p.x : p.y;
    const to = flat ? q.x : q.y;
    const existing = lines.find(line, from, to);
    if (existing) {
      existing.count++;
      return;
    }
    const [h1, h2] = new Hasher().numbers(p.x, p.y, q.x, q.y).parts();
    lines.insert(line, { a: p, b: q, count: 1, h1, h2 });
  }

  /**
   * De brugte stykker der rører udsnittet og som `relevant` godtager (fx kun
   * stykker i søgningens gitter), og en hash af dem der ikke afhænger af
   * rækkefølgen (til cachens nøgle).
   */
  inRegion(
    region: Rect,
    relevant: (a: Point, b: Point) => boolean,
  ): { used: UsedSegment[]; digest: string } {
    const used: UsedSegment[] = [];
    let sum1 = 0;
    let sum2 = 0;
    const x0 = region.x;
    const x1 = region.x + region.width;
    const y0 = region.y;
    const y1 = region.y + region.height;
    const visit = (entry: Entry) => {
      if (!relevant(entry.a, entry.b)) return;
      used.push({ a: entry.a, b: entry.b, count: entry.count });
      sum1 = (sum1 + Math.imul(entry.h1 ^ entry.count, 0x01000193)) >>> 0;
      sum2 = (sum2 + Math.imul(entry.h2 + entry.count, 0x5bd1e995)) >>> 0;
    };
    this.horizontal.collect(y0, y1, x0, x1, visit);
    this.vertical.collect(x0, x1, y0, y1, visit);
    return { used, digest: `${used.length}:${sum1.toString(36)}.${sum2.toString(36)}` };
  }
}
