// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';

/** Fælles begreber for linjeføringen med rette vinkler: sider, tilslutningspunkter og afstande. */

export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface Port {
  readonly side: Side;
  readonly point: Point;
  /** Punktet uden for nodens sikkerhedsafstand, hvor gitteret begynder. */
  readonly stub: Point;
}

/** Afstand fra nodernes kanter til linjerne omkring dem. */
export const CLEARANCE = 24;

export const OUT: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
