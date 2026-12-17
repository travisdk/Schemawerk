// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';

/** Rumligt indeks over det, en relationstekst ikke må dække: flader og linjestykker. */
const CELL = 128;

export interface Segment {
  readonly a: Point;
  readonly b: Point;
}

export const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

export const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

/** Om linjestykket går ind i rektanglets indre (Liang–Barsky). */
export function crosses({ a, b }: Segment, r: Rect): boolean {
  let from = 0;
  let to = 1;
  const sides = [
    [a.x - b.x, a.x - r.x],
    [b.x - a.x, r.x + r.width - a.x],
    [a.y - b.y, a.y - r.y],
    [b.y - a.y, r.y + r.height - a.y],
  ] as const;
  for (const [p, q] of sides) {
    if (p === 0) {
      if (q <= 0) return false;
      continue;
    }
    if (p < 0) from = Math.max(from, q / p);
    else to = Math.min(to, q / p);
  }
  return from < to;
}

class Cells<T> {
  private readonly cells = new Map<string, T[]>();

  add(box: Rect, item: T): void {
    for (const key of keys(box)) {
      const list = this.cells.get(key);
      if (list) list.push(item);
      else this.cells.set(key, [item]);
    }
  }

  near(box: Rect): Set<T> {
    const found = new Set<T>();
    for (const key of keys(box)) for (const item of this.cells.get(key) ?? []) found.add(item);
    return found;
  }
}

function keys(r: Rect): string[] {
  const result: string[] = [];
  for (let x = Math.floor(r.x / CELL); x <= Math.floor((r.x + r.width) / CELL); x++)
    for (let y = Math.floor(r.y / CELL); y <= Math.floor((r.y + r.height) / CELL); y++)
      result.push(`${x} ${y}`);
  return result;
}

export class LabelObstacles {
  private readonly rects = new Cells<Rect>();
  private readonly marks = new Cells<Rect>();
  private readonly segments = new Cells<Segment>();

  addRect(rect: Rect): void {
    this.rects.add(rect, rect);
  }

  /** En ende eller en anden tekst: må aldrig dækkes, heller ikke når den ligger om ankeret. */
  addMark(rect: Rect): void {
    this.marks.add(rect, rect);
  }

  /** Lange linjer deles i stykker, så en skrå linje ikke fylder hele sit omskrevne rektangel. */
  addSegment({ a, b }: Segment): void {
    const pieces = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / CELL));
    const at = (i: number) => ({
      x: a.x + ((b.x - a.x) * i) / pieces,
      y: a.y + ((b.y - a.y) * i) / pieces,
    });
    for (let i = 0; i < pieces; i++) {
      const piece = { a: at(i), b: at(i + 1) };
      this.segments.add(
        {
          x: Math.min(piece.a.x, piece.b.x),
          y: Math.min(piece.a.y, piece.b.y),
          width: Math.abs(piece.a.x - piece.b.x),
          height: Math.abs(piece.a.y - piece.b.y),
        },
        piece,
      );
    }
  }

  /**
   * Hvor meget en tekst med denne boks ville dække; 0 betyder fri. En flade der rummer hele linjen
   * (`line`, dens omskrevne rektangel) er en ramme omkring relationen og tæller ikke. Det er ikke
   * nok at rumme et punkt på linjen: den starter inden for det omskrevne rektangel om en cirkel.
   */
  penalty(box: Rect, line: Rect): number {
    let total = 0;
    for (const r of this.rects.near(box)) {
      if (!contains(r, line)) total += overlapArea(box, r);
    }
    for (const r of this.marks.near(box)) total += overlapArea(box, r);
    for (const s of this.segments.near(box)) if (crosses(s, box)) total += 200;
    return total;
  }
}
