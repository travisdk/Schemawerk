// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { rectsOverlap } from './geometry';

/** Luften mellem et element og en beholders kant, når elementet ligger uden for den. */
export const CONTAINER_MARGIN = 16;

/** Midtpunktet af en firkant. */
export const centerOf = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

export const containsPoint = (r: Rect, p: Point): boolean =>
  p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

/** De fire pladser lige uden for en beholder, nærmest først. */
function placesOutside(rect: Rect, c: Rect, margin: number): Point[] {
  return [
    { x: c.x - margin - rect.width, y: rect.y },
    { x: c.x + c.width + margin, y: rect.y },
    { x: rect.x, y: c.y - margin - rect.height },
    { x: rect.x, y: c.y + c.height + margin },
  ].sort((a, b) => Math.hypot(a.x - rect.x, a.y - rect.y) - Math.hypot(b.x - rect.x, b.y - rect.y));
}

/**
 * Et element, der ikke er medlem af en beholder, må ikke ligge delvist i den: det flyttes det korteste
 * stykke ud, til det er helt uden for kanten (med `margin`), uden at havne i en anden beholder.
 * Returnerer den nye øverste venstre hjørne (uændret, hvis elementet allerede er frit).
 */
export function pushOutside(
  rect: Rect,
  containers: readonly Rect[],
  margin = CONTAINER_MARGIN,
): Point {
  let current = rect;
  for (let round = 0; round <= containers.length; round++) {
    const hit = containers.find((c) => rectsOverlap(current, c));
    if (!hit) break;
    const places = placesOutside(current, hit, margin);
    const free = places.find((p) =>
      containers.every((c) => !rectsOverlap({ ...current, x: p.x, y: p.y }, c)),
    );
    const next = free ?? places[0];
    if (!next) break;
    current = { ...current, x: next.x, y: next.y };
  }
  return { x: current.x, y: current.y };
}

/** Den beholder, hvis rektangel indeholder midtpunktet af `rect` (den mindste, hvis flere). */
export function containerAt(
  rect: Rect,
  containers: ReadonlyMap<string, Rect>,
  exclude?: string,
): string | null {
  const center = centerOf(rect);
  let best: { id: string; area: number } | null = null;
  for (const [id, c] of containers) {
    if (id === exclude || !containsPoint(c, center)) continue;
    const area = c.width * c.height;
    if (!best || area < best.area) best = { id, area };
  }
  return best?.id ?? null;
}
