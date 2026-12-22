// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Rect } from '@schemawerk/core';

/** SVG's affine matrix [a, b, c, d, e, f]. */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function multiply(m: Matrix, k: Matrix): Matrix {
  return [
    m[0] * k[0] + m[2] * k[1],
    m[1] * k[0] + m[3] * k[1],
    m[0] * k[2] + m[2] * k[3],
    m[1] * k[2] + m[3] * k[3],
    m[0] * k[4] + m[2] * k[5] + m[4],
    m[1] * k[4] + m[3] * k[5] + m[5],
  ];
}

function single(name: string, v: number[]): Matrix {
  const [a = 0, b, c = 0, d = 0, e = 0, f = 0] = v;
  if (name === 'translate') return [1, 0, 0, 1, a, b ?? 0];
  if (name === 'scale') return [a, 0, 0, b ?? a, 0, 0];
  if (name === 'matrix') return [a, b ?? 0, c, d, e, f];
  if (name === 'rotate') {
    const angle = (a * Math.PI) / 180;
    const turn: Matrix = [
      Math.cos(angle),
      Math.sin(angle),
      -Math.sin(angle),
      Math.cos(angle),
      0,
      0,
    ];
    const around: Matrix = [1, 0, 0, 1, b ?? 0, c];
    return multiply(multiply(around, turn), [1, 0, 0, 1, -(b ?? 0), -c]);
  }
  return IDENTITY;
}

/** Attributten `transform` som én matrix. */
export function parseTransform(value: string | undefined): Matrix {
  let result = IDENTITY;
  for (const [, name = '', args = ''] of (value ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g))
    result = multiply(
      result,
      single(
        name,
        args
          .split(/[\s,]+/)
          .filter(Boolean)
          .map(Number),
      ),
    );
  return result;
}

/** Det mindste akseparallelle rektangel om rektanglet efter matricen. */
export function transformRect(m: Matrix, r: Rect): Rect {
  const corners = [
    [r.x, r.y],
    [r.x + r.width, r.y],
    [r.x, r.y + r.height],
    [r.x + r.width, r.y + r.height],
  ].map(([x = 0, y = 0]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] as const);
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function intersect(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  };
}
