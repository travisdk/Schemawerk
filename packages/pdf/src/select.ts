// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  PageSetupError,
  type EdgeLayout,
  type LayoutResult,
  type NodeLayout,
  type Rect,
} from '@schemawerk/core';

/** Alle punkter i en SVG-sti med absolutte M/L/C/Q-kommandoer (relationernes linjeføring). */
function pathPoints(path: unknown): { x: number; y: number }[] {
  if (typeof path !== 'string') return [];
  const numbers = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const points = [];
  for (let i = 0; i + 1 < numbers.length; i += 2)
    points.push({ x: numbers[i] ?? 0, y: numbers[i + 1] ?? 0 });
  return points;
}

function boundsOf(nodes: Iterable<NodeLayout>, edges: Iterable<EdgeLayout>): Rect {
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number) => {
    xs.push(x);
    ys.push(y);
  };
  for (const n of nodes) {
    add(n.x, n.y);
    add(n.x + n.width, n.y + n.height);
  }
  for (const e of edges) {
    for (const p of [e.sourcePoint, e.targetPoint, ...pathPoints(e.data.linePath)]) add(p.x, p.y);
  }
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/**
 * Kun de markerede elementer, hvor de står i diagrammet: markerede noder, markerede forbindelser
 * med deres ender, og forbindelser mellem to markerede noder.
 */
export function selectLayout(layout: LayoutResult, ids: readonly string[]): LayoutResult {
  const chosen = new Set(ids);
  const wanted = new Set([...layout.nodes.keys()].filter((id) => chosen.has(id)));
  for (const edge of layout.edges.values())
    if (chosen.has(edge.id)) {
      wanted.add(edge.source);
      wanted.add(edge.target);
    }
  const nodes = new Map([...layout.nodes].filter(([id]) => wanted.has(id)));
  const edges = new Map(
    [...layout.edges].filter(
      ([id, e]) => chosen.has(id) || (nodes.has(e.source) && nodes.has(e.target)),
    ),
  );
  if (nodes.size === 0) throw new PageSetupError('emptySelection', 'Nothing is selected');
  return { nodes, edges, bounds: boundsOf(nodes.values(), edges.values()) };
}
