// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Rect } from '@schemawerk/core';

const CELL = 512;

/**
 * Rumligt indeks over nodernes rektangler (udvidet med en margen), så
 * linjeføringen hurtigt kan finde forhindringerne i et udsnit uden at se på
 * alle noder. Resultatet har altid nodernes oprindelige rækkefølge.
 */
export class ObstacleIndex {
  private readonly cells = new Map<number, number[]>();
  private readonly seen: Uint32Array;
  private stamp = 0;

  constructor(
    private readonly entries: readonly (readonly [string, Rect])[],
    private readonly pad: number,
  ) {
    this.seen = new Uint32Array(entries.length);
    entries.forEach(([, r], index) => {
      forCells(r.x - pad, r.y - pad, r.x + r.width + pad, r.y + r.height + pad, (cell) => {
        const list = this.cells.get(cell);
        if (list) list.push(index);
        else this.cells.set(cell, [index]);
      });
    });
  }

  /** Rektangler hvis margen rører udsnittet, undtagen noderne i `open`. */
  query(region: Rect, open?: ReadonlySet<string>): Rect[] {
    const stamp = ++this.stamp;
    const found: number[] = [];
    const x1 = region.x + region.width;
    const y1 = region.y + region.height;
    forCells(region.x, region.y, x1, y1, (cell) => {
      for (const index of this.cells.get(cell) ?? []) {
        if (this.seen[index] === stamp) continue;
        this.seen[index] = stamp;
        const [id, r] = this.entries[index] as readonly [string, Rect];
        if (open?.has(id)) continue;
        if (
          r.x - this.pad <= x1 &&
          r.x + r.width + this.pad >= region.x &&
          r.y - this.pad <= y1 &&
          r.y + r.height + this.pad >= region.y
        )
          found.push(index);
      }
    });
    return found.sort((a, b) => a - b).map((index) => this.entries[index]?.[1] as Rect);
  }
}

function forCells(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  visit: (cell: number) => void,
): void {
  const cx0 = Math.floor(x0 / CELL);
  const cx1 = Math.floor(x1 / CELL);
  const cy0 = Math.floor(y0 / CELL);
  const cy1 = Math.floor(y1 / CELL);
  // Cellerne nummereres langs et stort, fast gitter (op til ±2^20 celler pr. akse).
  for (let x = cx0; x <= cx1; x++) for (let y = cy0; y <= cy1; y++) visit(x * 2_097_152 + y);
}
