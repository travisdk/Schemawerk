// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { Point, Rect } from '@schemawerk/core';
import { createRouteCache, routeOrthogonalEdges, type OrthoEdge } from './ortho-router';
import { Hasher, RouteCache } from './route-cache';

/** Et gitter af noder med forbindelser til naboer og et par lange på tværs (fast frø). */
function grid(columns: number, rows: number) {
  const rects = new Map<string, Rect>();
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++)
      rects.set(`n${r}_${c}`, {
        x: c * 220,
        y: r * 160,
        width: 120 + ((r + c) % 3) * 20,
        height: 70,
      });
  const edges: OrthoEdge[] = [];
  const link = (a: string, b: string) => edges.push({ id: `${a}>${b}`, source: a, target: b });
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
      if (c + 1 < columns) link(`n${r}_${c}`, `n${r}_${c + 1}`);
      if (r + 1 < rows && (r + c) % 2 === 0) link(`n${r}_${c}`, `n${r + 1}_${c}`);
      if (r + 2 < rows && c + 3 < columns && (r * c) % 5 === 1)
        link(`n${r}_${c}`, `n${r + 2}_${c + 3}`);
    }
  return { rects, edges };
}

function crossesInterior(a: Point, b: Point, r: Rect): boolean {
  const x0 = Math.min(a.x, b.x);
  const x1 = Math.max(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const y1 = Math.max(a.y, b.y);
  return x1 > r.x + 0.5 && x0 < r.x + r.width - 0.5 && y1 > r.y + 0.5 && y0 < r.y + r.height - 0.5;
}

const moved = (rects: Map<string, Rect>, id: string, dx: number, dy: number) => {
  const next = new Map(rects);
  const r = rects.get(id) as Rect;
  next.set(id, { ...r, x: r.x + dx, y: r.y + dy });
  return next;
};

describe('linjeføringens cache', () => {
  it('samme input giver samme ruter, og anden gang genbruges alle søgninger', () => {
    const { rects, edges } = grid(6, 5);
    const cache = createRouteCache();
    const first = routeOrthogonalEdges(edges, rects, undefined, cache);
    const misses = cache.misses;
    expect(misses).toBeGreaterThan(edges.length);
    const second = routeOrthogonalEdges(edges, rects, undefined, cache);
    expect(second).toEqual(first);
    expect(cache.misses).toBe(misses);
    expect(cache.hits).toBe(misses);
  });

  it('med og uden cache giver samme resultat', () => {
    const { rects, edges } = grid(5, 4);
    const warm = createRouteCache();
    routeOrthogonalEdges(edges, moved(rects, 'n1_1', 40, 20), undefined, warm);
    expect(routeOrthogonalEdges(edges, rects, undefined, warm)).toEqual(
      routeOrthogonalEdges(edges, rects, undefined, createRouteCache()),
    );
  });

  it('flyttes én node, beregnes kun forbindelser i nærheden igen, og fjerne ruter står stille', () => {
    const { rects, edges } = grid(10, 6);
    const cache = createRouteCache();
    const before = routeOrthogonalEdges(edges, rects, undefined, cache);
    const searches = cache.misses + cache.hits;
    cache.hits = 0;
    cache.misses = 0;
    const after = routeOrthogonalEdges(edges, moved(rects, 'n0_0', -20, -20), undefined, cache);
    expect(cache.misses).toBeLessThan(searches / 5);
    // Forbindelser langt fra den flyttede node er præcis som før.
    const far = edges.filter((e) => e.source.endsWith('_9') || e.source.startsWith('n5_'));
    expect(far.length).toBeGreaterThan(5);
    for (const e of far) expect(after.get(e.id)).toEqual(before.get(e.id));
  });

  it('ingen rute går gennem en node, heller ikke efter flytninger med cache', () => {
    const { rects, edges } = grid(8, 5);
    const cache = createRouteCache();
    let current = rects;
    for (const [id, dx, dy] of [
      ['n2_3', 60, 40],
      ['n1_5', -80, 30],
      ['n3_1', 100, -60],
    ] as const) {
      current = moved(current, id, dx, dy);
      const routes = routeOrthogonalEdges(edges, current, undefined, cache);
      for (const edge of edges) {
        const path = routes.get(edge.id) ?? [];
        expect(path.length).toBeGreaterThan(1);
        for (const [rid, r] of current) {
          if (rid === edge.source || rid === edge.target) continue;
          for (let i = 1; i < path.length; i++)
            expect(crossesInterior(path[i - 1] as Point, path[i] as Point, r)).toBe(false);
        }
      }
    }
  });

  it('glemmer de mindst brugte poster over grænsen', () => {
    const cache = new RouteCache<number>(2);
    cache.get('a', () => 1);
    cache.get('b', () => 2);
    cache.get('a', () => 0);
    cache.get('c', () => 3);
    // 'a' blev brugt efter 'b', så det er 'b' der er glemt.
    expect(cache.size).toBe(2);
    expect(cache.get('a', () => 0)).toBe(1);
    expect(cache.get('c', () => 0)).toBe(3);
    expect(cache.get('b', () => 9)).toBe(9);
  });

  it('hashen skelner tal ned til bitmønsteret', () => {
    const h = (...v: number[]) => new Hasher().numbers(...v).digest();
    expect(h(1, 2)).toBe(h(1, 2));
    expect(h(1, 2)).not.toBe(h(2, 1));
    expect(h(0.1 + 0.2)).not.toBe(h(0.3));
  });
});
