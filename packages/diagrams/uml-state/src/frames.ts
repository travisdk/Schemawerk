// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { LayoutResult, Point, Rect } from '@schemawerk/core';
import { pushOutside } from '@schemawerk/diagram-common';
import { ancestorsOf, descendantsOf, hasChildren, type StateTree } from './hierarchy';

/** Rammerne et element ikke er en del af: alle sammensatte tilstande undtagen dem, det havner i, og dets eget. */
function foreignFrames(
  layout: LayoutResult,
  tree: StateTree,
  id: string,
  landing: string | null,
): Rect[] {
  const own = new Set([id, ...descendantsOf(tree, id)]);
  const inside = new Set(landing ? [landing, ...ancestorsOf(tree, landing)] : []);
  return [...layout.nodes.values()]
    .filter((n) => hasChildren(tree, n.id) && !own.has(n.id) && !inside.has(n.id))
    .map((n) => ({ x: n.x, y: n.y, width: n.width, height: n.height }));
}

/** Hvor langt et element skal flyttes, så det ikke hænger halvt ind i en ramme, det ikke er medlem af. */
export function shiftOutOfFrames(
  layout: LayoutResult,
  tree: StateTree,
  id: string,
  landing: string | null,
  target: Rect,
): Point {
  const clear = pushOutside(target, foreignFrames(layout, tree, id, landing));
  return { x: clear.x - target.x, y: clear.y - target.y };
}
