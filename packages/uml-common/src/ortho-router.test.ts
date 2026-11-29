// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { Point, Rect } from '@schemawerk/core';
import { routeOrthogonalEdges, simplify } from './ortho-router';

const box = (x: number, y: number, width = 100, height = 60): Rect => ({ x, y, width, height });

/** Om et stykke krydser det indre af et rektangel. */
function crosses(a: Point, b: Point, r: Rect): boolean {
  const steps = 50;
  for (let i = 1; i < steps; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps };
    if (p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height) return true;
  }
  return false;
}

const axisAligned = (points: readonly Point[]) =>
  points.slice(1).every((b, i) => {
    const a = points[i] as Point;
    return Math.abs(a.x - b.x) < 0.01 || Math.abs(a.y - b.y) < 0.01;
  });

describe('ruteplanlægning med rette vinkler', () => {
  it('fri bane: ét lige stykke mellem de nærmeste sider', () => {
    const rects = new Map([
      ['a', box(0, 0)],
      ['b', box(300, 0)],
    ]);
    const path = routeOrthogonalEdges([{ id: 'e', source: 'a', target: 'b' }], rects).get('e');
    expect(path).toEqual([
      { x: 100, y: 30 },
      { x: 300, y: 30 },
    ]);
  });

  it('går uden om en node der står i vejen', () => {
    const rects = new Map([
      ['a', box(0, 0)],
      ['mid', box(250, 0)],
      ['c', box(500, 0)],
    ]);
    const path = routeOrthogonalEdges([{ id: 'e', source: 'a', target: 'c' }], rects).get('e');
    if (!path) throw new Error('ingen vej');
    expect(axisAligned(path)).toBe(true);
    for (let i = 1; i < path.length; i++)
      expect(crosses(path[i - 1] as Point, path[i] as Point, box(250, 0))).toBe(false);
    expect(path[0]?.x === 100 || path[0]?.y === 0 || path[0]?.y === 60).toBe(true);
  });

  it('flere forbindelser på samme side får hvert sit punkt', () => {
    const rects = new Map([
      ['kunde', box(400, 100)],
      ['a', box(0, 0)],
      ['b', box(0, 220)],
    ]);
    const paths = routeOrthogonalEdges(
      [
        { id: 'e1', source: 'a', target: 'kunde' },
        { id: 'e2', source: 'b', target: 'kunde' },
      ],
      rects,
    );
    const p1 = paths.get('e1') ?? [];
    const p2 = paths.get('e2') ?? [];
    expect(p1.at(-1)).not.toEqual(p2.at(-1));
    // Ingen fælles stykker (de ligger ikke oven i hinanden).
    const segments = (p: readonly Point[]) =>
      p
        .slice(1)
        .map((b, i) =>
          JSON.stringify(
            [p[i], b].sort((x, y) => (x?.x ?? 0) - (y?.x ?? 0) || (x?.y ?? 0) - (y?.y ?? 0)),
          ),
        );
    const shared = segments(p1).filter((s) => segments(p2).includes(s));
    expect(shared).toEqual([]);
  });

  it('to forbindelser fra venstre ind på samme side fordeles i rækkefølge', () => {
    const rects = new Map([
      ['kunde', box(400, 100, 100, 120)],
      ['a', box(0, 60)],
      ['b', box(0, 200)],
    ]);
    const paths = routeOrthogonalEdges(
      [
        { id: 'e1', source: 'a', target: 'kunde' },
        { id: 'e2', source: 'b', target: 'kunde' },
      ],
      rects,
    );
    const end1 = paths.get('e1')?.at(-1);
    const end2 = paths.get('e2')?.at(-1);
    expect(end1?.x).toBe(400);
    expect(end2?.x).toBe(400);
    expect(end1?.y).toBeLessThan(end2?.y ?? 0);
  });

  it('simplify fjerner punkter på linje og dubletter', () => {
    expect(
      simplify([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 30 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 30 },
    ]);
  });

  it('modsatrettede lige forbindelser lægges side om side, ikke oven i hinanden', () => {
    const rects = new Map([
      ['a', box(0, 0)],
      ['b', box(0, 200)],
    ]);
    const paths = routeOrthogonalEdges(
      [
        { id: 'frem', source: 'a', target: 'b' },
        { id: 'tilbage', source: 'b', target: 'a' },
      ],
      rects,
    );
    const frem = paths.get('frem') ?? [];
    const tilbage = paths.get('tilbage') ?? [];
    expect(frem).toHaveLength(2);
    expect(tilbage).toHaveLength(2);
    expect(Math.abs((frem[0]?.x ?? 0) - (tilbage[0]?.x ?? 0))).toBe(16);
    expect(frem[0]?.x).toBe(frem[1]?.x);
    expect(tilbage[0]?.x).toBe(tilbage[1]?.x);
  });
});
