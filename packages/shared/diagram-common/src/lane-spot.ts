// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { containerAt } from './container-drop';
import { findFreeSpot } from './free-spot';
import { rectsOverlap } from './geometry';

/**
 * Plads til en ny figur i et diagram med svømmebaner: ligger den i en bane, hører den til den; ellers
 * ligger den helt uden for banerne.
 */
export function spotInLanes(
  figures: readonly Rect[],
  lanes: ReadonlyMap<string, Rect>,
  preferred: Point,
  size: { readonly width: number; readonly height: number },
): { at: Point; lane: string | null } {
  const at = findFreeSpot(figures, preferred, size);
  const rect = { ...at, ...size };
  const lane = containerAt(rect, lanes);
  if (lane || ![...lanes.values()].some((box) => rectsOverlap(box, rect))) return { at, lane };
  return { at: findFreeSpot([...figures, ...lanes.values()], preferred, size), lane: null };
}
