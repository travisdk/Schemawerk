// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';

/** Værktøjslinjens afstand fra relationens linje; mere end klikfladens halve bredde (7), også på skrå. */
const GAP = 20;

export interface ToolbarAnchor {
  /** Punktet værktøjslinjens kant (eller hjørne) sidder i. */
  readonly point: Point;
  /** Retningen værktøjslinjen strækker sig i fra punktet; en enhedsvektor. */
  readonly away: Point;
}

/** Retningen af det lige stykke, punktet ligger på; null for kurver (løkker til sig selv). */
function segmentDirection(linePath: string, at: Point): Point | null {
  if (!/^M[^CQA]*$/.test(linePath)) return null;
  const numbers = (linePath.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  let best: { direction: Point; distance: number } | null = null;
  for (let i = 0; i + 3 < numbers.length; i += 2) {
    const [ax = 0, ay = 0, bx = 0, by = 0] = numbers.slice(i, i + 4);
    const length = Math.hypot(bx - ax, by - ay);
    if (length === 0) continue;
    const direction = { x: (bx - ax) / length, y: (by - ay) / length };
    const along = (at.x - ax) * direction.x + (at.y - ay) * direction.y;
    const t = Math.min(length, Math.max(0, along));
    const distance = Math.hypot(at.x - ax - direction.x * t, at.y - ay - direction.y * t);
    if (!best || distance < best.distance) best = { direction, distance };
  }
  return best?.direction ?? null;
}

/**
 * Hvor relationens værktøjslinje sidder: vinkelret ud fra linjens midte, væk fra navneteksten,
 * så den ikke dækker linjen og opfanger et klik, der skulle markere relationen.
 */
export function toolbarAnchor(linePath: string, mid: Point, label: Point): ToolbarAnchor {
  const direction = segmentDirection(linePath, mid);
  let away: Point = { x: 0, y: -1 };
  if (direction) {
    const normal = { x: direction.y, y: -direction.x };
    const towardLabel = (label.x - mid.x) * normal.x + (label.y - mid.y) * normal.y;
    // Uden navn til en af siderne vælges undersiden (væk fra fragmenters overskrifter over linjen).
    const flip = towardLabel > 0.5 || (towardLabel >= -0.5 && normal.y < 0);
    away = flip ? { x: -normal.x, y: -normal.y } : normal;
  }
  return { point: { x: mid.x + away.x * GAP, y: mid.y + away.y * GAP }, away };
}

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Afstande langs linjen (px) hvor værktøjslinjen prøves, når begge sider er optaget. */
const ALONG = [70, -70, 120, -120, 170, -170];

/**
 * Pladserne værktøjslinjen prøves på, i rækkefølge: den foretrukne side, modsat side, og midt på linjen et stykke
 * til hver side (så den ikke dækker navnet eller en nabolinjes tekst).
 */
export function toolbarCandidates(linePath: string, mid: Point, label: Point): ToolbarAnchor[] {
  const first = toolbarAnchor(linePath, mid, label);
  const opposite = {
    point: { x: mid.x - first.away.x * GAP, y: mid.y - first.away.y * GAP },
    away: { x: -first.away.x, y: -first.away.y },
  };
  const direction = segmentDirection(linePath, mid) ?? { x: 1, y: 0 };
  const along = ALONG.map((d) => ({
    point: { x: mid.x + direction.x * d, y: mid.y + direction.y * d },
    away: { x: 0, y: 0 },
  }));
  return [first, opposite, ...along];
}

/** Rammen værktøjslinjen får på en plads: kanten sidder i punktet og strækker sig i `away`s retning. */
export function toolbarBox(anchor: ToolbarAnchor, size: { width: number; height: number }): Box {
  return {
    x: anchor.point.x + ((anchor.away.x - 1) * size.width) / 2,
    y: anchor.point.y + ((anchor.away.y - 1) * size.height) / 2,
    width: size.width,
    height: size.height,
  };
}

const overlapArea = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** Nummeret på den første plads uden overlap med `obstacles`; ellers den med mindst overlap. */
export function pickToolbarSpot(
  candidates: readonly ToolbarAnchor[],
  size: { width: number; height: number },
  obstacles: readonly Box[],
): number {
  let best = 0;
  let bestArea = Infinity;
  for (const [i, candidate] of candidates.entries()) {
    const box = toolbarBox(candidate, size);
    const area = obstacles.reduce((sum, o) => sum + overlapArea(box, o), 0);
    if (area === 0) return i;
    if (area < bestArea) [best, bestArea] = [i, area];
  }
  return best;
}
