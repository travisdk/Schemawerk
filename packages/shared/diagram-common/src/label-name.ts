// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Reglen for en relations navn: midt på linjen (rette vinkler: midt på det længste stykke), over vandrette
 * og til højre for lodrette stykker. Kun hvis teksten dér rammer et element, en anden tekst eller en linje,
 * flyttes den det mindste stykke ad linjen mod en fri plads.
 */
import type { Point } from '@schemawerk/core';
import { besideAt, lengthOf, middleOf } from './label-line';

const STEP = 4;
const GAPS = [5, 14, 28, 48, 80, 116];

interface Size {
  readonly width: number;
  readonly height: number;
}

/** Det linjeføringen giver videre om navnet ud over selve linjen. */
export interface NameHints {
  /** Brugerens placering: andelen af linjens længde. */
  readonly labelAt?: number;
  /** Navnet hører til kildeenden (en vagt ved en valg-rombe). */
  readonly labelNearSource?: boolean;
}

export interface NamePlace {
  readonly points: readonly Point[];
  readonly rightAngled: boolean;
  /** Teksten hører til kildeenden (en vagt ved en valg-rombe), ikke til midten. */
  readonly nearSource: boolean;
  readonly size: Size;
  /** Hvor meget teksten med midten her ville dække; 0 er fri. */
  blocked(at: Point): number;
}

/** Afstande fra den faste plads, mindste flytning først. */
function* outwards(from: number, total: number) {
  yield from;
  for (let d = STEP; d <= total; d += STEP) {
    if (from - d >= 0) yield from - d;
    if (from + d <= total) yield from + d;
  }
}

export function placeName({ points, rightAngled, nearSource, size, blocked }: NamePlace): Point {
  const total = lengthOf(points);
  const home = nearSource ? Math.min(40, total / 2) : middleOf(points, rightAngled);
  let best = { point: besideAt(points, home, size, GAPS[0] as number), cost: Infinity };
  for (const gap of GAPS)
    for (const side of [1, -1] as const)
      for (const s of outwards(home, total)) {
        const point = besideAt(points, s, size, gap, side);
        const cost = blocked(point);
        if (cost === 0) return point;
        if (cost < best.cost) best = { point, cost };
      }
  return best.point;
}

/** Navnet på en løkke: udad fra elementet, til der er frit. Null, hvis der ikke er det. */
export function placeLoopName(
  source: Point,
  target: Point,
  from: Point,
  size: { width: number; height: number },
  blocked: (at: Point) => number,
): Point | null {
  const x = from.x - (source.x + target.x) / 2;
  const y = from.y - (source.y + target.y) / 2;
  const length = Math.hypot(x, y) || 1;
  const reach = (Math.abs(x) * size.width + Math.abs(y) * size.height) / 2 / length;
  for (const gap of GAPS) {
    const out = reach + gap;
    const at = { x: from.x + (x / length) * out, y: from.y + (y / length) * out };
    if (blocked(at) === 0) return at;
  }
  return null;
}
