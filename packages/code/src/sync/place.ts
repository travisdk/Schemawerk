// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge, DiagramNode } from '@schemawerk/core';
import { findFreeSpot, nodePosition } from '@schemawerk/uml-common';

const GAP = 60;

type Measure = (node: DiagramNode) => { readonly width: number; readonly height: number };

/** Placerer nye noder under en de har relation til, ellers til højre for alt. Resten flyttes ikke. */
export function placeNew(
  placed: readonly DiagramNode[],
  added: readonly DiagramNode[],
  edges: readonly DiagramEdge[],
  measure: Measure,
): DiagramNode[] {
  const boxOf = (n: DiagramNode) => ({ ...nodePosition(n), ...measure(n) });
  const boxes = new Map(placed.map((n) => [n.id, boxOf(n)]));
  return added.map((node) => {
    const { width, height } = measure(node);
    const neighbor = edges
      .filter((e) => e.source === node.id || e.target === node.id)
      .map((e) => boxes.get(e.source === node.id ? e.target : e.source))
      .find((b) => b !== undefined);
    const all = [...boxes.values()];
    const start = neighbor
      ? { x: neighbor.x, y: neighbor.y + neighbor.height + GAP }
      : {
          x: all.length ? Math.max(...all.map((b) => b.x + b.width)) + GAP : 0,
          y: all.length ? Math.min(...all.map((b) => b.y)) : 0,
        };
    const at = findFreeSpot(all, start, { width, height });
    boxes.set(node.id, { x: at.x, y: at.y, width, height });
    return { ...node, data: { ...node.data, x: at.x, y: at.y } };
  });
}
