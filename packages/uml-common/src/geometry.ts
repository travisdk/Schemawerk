// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@diagrammix/core';

export const GRID = 8;

export function snap(value: number, grid = GRID): number {
  return Math.round(value / grid) * grid;
}

export function center(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Enhedsvektor fra a mod b (eller (1, 0) hvis punkterne falder sammen). */
export function direction(a: Point, b: Point): Point {
  const d = distance(a, b);
  return d === 0 ? { x: 1, y: 0 } : { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}

export function add(p: Point, v: Point, scale = 1): Point {
  return { x: p.x + v.x * scale, y: p.y + v.y * scale };
}

/** Normalvektor (drejet 90° mod uret i skærmkoordinater). */
export function normal(v: Point): Point {
  return { x: v.y, y: -v.x };
}

/**
 * Hvor en stråle fra rektanglets centrum mod et punkt rammer kanten.
 * Bruges til at lade kanter starte og slutte præcis på nodernes omrids.
 */
export function clipToRect(rect: Rect, toward: Point): Point {
  const c = center(rect);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const hw = rect.width / 2;
  const hh = rect.height / 2;
  const scale = Math.min(
    dx === 0 ? Infinity : hw / Math.abs(dx),
    dy === 0 ? Infinity : hh / Math.abs(dy),
  );
  return { x: c.x + dx * scale, y: c.y + dy * scale };
}

export function rectsOverlap(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.x < b.x + b.width + margin &&
    b.x < a.x + a.width + margin &&
    a.y < b.y + b.height + margin &&
    b.y < a.y + a.height + margin
  );
}

export function unionRects(rects: readonly Rect[]): Rect {
  if (rects.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
