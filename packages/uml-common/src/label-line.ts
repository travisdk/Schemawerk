// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * En linje målt i længde: hvor midten af en tekst hører til, og hvor teksten står ved et givet punkt.
 * Bruges både af den automatiske placering og når brugeren trækker en tekst.
 */
import type { Point, Rect } from '@schemawerk/core';
import { add, direction, distance } from './geometry';

export const lengthOf = (points: readonly Point[]) =>
  points.reduce((sum, p, i) => sum + (i === 0 ? 0 : distance(points[i - 1] as Point, p)), 0);

/** Punktet `s` pixels henne ad linjen og linjens retning dér. */
export function along(points: readonly Point[], s: number): { at: Point; dir: Point } {
  let left = s;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i] as Point;
    const b = points[i + 1] as Point;
    const length = distance(a, b);
    if (left <= length || i === points.length - 2)
      return { at: add(a, direction(a, b), Math.min(left, length)), dir: direction(a, b) };
    left -= length;
  }
  return { at: points[0] ?? { x: 0, y: 0 }, dir: { x: 1, y: 0 } };
}

/** Oversiden af linjen; til højre, når den er lodret. */
export function upperNormal(dir: Point): Point {
  const n = { x: -dir.y, y: dir.x };
  return n.y > 0.01 || (Math.abs(n.y) <= 0.01 && n.x < 0) ? { x: -n.x, y: -n.y } : n;
}

/** Tekstens midtpunkt ud for punktet `s`, `gap` fra linjen; `side` -1 er undersiden. */
export function besideAt(
  points: readonly Point[],
  s: number,
  size: Pick<Rect, 'width' | 'height'>,
  gap: number,
  side: 1 | -1 = 1,
): Point {
  const { at, dir } = along(points, s);
  const n = upperNormal(dir);
  const reach = gap + (Math.abs(n.x) * size.width) / 2 + (Math.abs(n.y) * size.height) / 2;
  return add(at, n, side * reach);
}

/** Tekstens faste plads: midt på linjen, ved rette vinkler midt på det længste lige stykke. */
export function middleOf(points: readonly Point[], rightAngled: boolean): number {
  if (!rightAngled) return lengthOf(points) / 2;
  let before = 0;
  let best = { length: -1, middle: 0 };
  for (let i = 1; i < points.length; i++) {
    const length = distance(points[i - 1] as Point, points[i] as Point);
    if (length > best.length + 0.5) best = { length, middle: before + length / 2 };
    before += length;
  }
  return best.middle;
}

/** Hvor langt henne ad linjen (0–1) punktet tættest på `p` ligger. */
export function fractionNear(points: readonly Point[], p: Point): number {
  const total = lengthOf(points);
  if (total === 0) return 0.5;
  let before = 0;
  let best = { distance: Infinity, s: 0 };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    const length = distance(a, b);
    const dir = direction(a, b);
    const s = Math.max(0, Math.min(length, (p.x - a.x) * dir.x + (p.y - a.y) * dir.y));
    const off = distance(p, add(a, dir, s));
    if (off < best.distance) best = { distance: off, s: before + s };
    before += length;
  }
  return best.s / total;
}
