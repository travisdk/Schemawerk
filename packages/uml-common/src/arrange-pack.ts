// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';
import type { ArrangeEdge, ArrangeNode } from './arrange';

/** Usammenhængende dele af et diagram: hver arrangeres for sig og pakkes derefter i hylder. */

export interface Component {
  readonly nodes: ArrangeNode[];
  readonly edges: ArrangeEdge[];
}

/** Delene i rækkefølge efter deres første node i input. */
export function splitComponents(
  nodes: readonly ArrangeNode[],
  edges: readonly ArrangeEdge[],
): Component[] {
  const parent = new Map(nodes.map((n) => [n.id, n.id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root) ?? root;
    parent.set(id, root);
    return root;
  };
  for (const e of edges) parent.set(find(e.source), find(e.target));
  const parts = new Map<string, Component>();
  for (const n of nodes) {
    const root = find(n.id);
    const part = parts.get(root) ?? { nodes: [], edges: [] };
    part.nodes.push(n);
    parts.set(root, part);
  }
  for (const e of edges) parts.get(find(e.source))?.edges.push(e);
  return [...parts.values()];
}

interface Placed {
  readonly nodes: readonly ArrangeNode[];
  readonly positions: ReadonlyMap<string, Point>;
}

function boundsOf(part: Placed) {
  let width = 0;
  let height = 0;
  for (const n of part.nodes) {
    const p = part.positions.get(n.id) ?? { x: 0, y: 0 };
    width = Math.max(width, p.x + n.width);
    height = Math.max(height, p.y + n.height);
  }
  return { width, height };
}

/**
 * De største dele først (ved lige store: den første i input), fra venstre mod højre i hylder, der
 * højst er så brede, at det hele bliver omtrent `aspect` gange så bredt som højt.
 */
export function packComponents(
  parts: readonly Placed[],
  aspect: number,
  gapX: number,
  gapY: number,
): Map<string, Point> {
  const sized = parts
    .map((part, index) => ({ part, index, ...boundsOf(part) }))
    .sort((a, b) => b.part.nodes.length - a.part.nodes.length || a.index - b.index);
  const area = sized.reduce((sum, s) => sum + (s.width + gapX) * (s.height + gapY), 0);
  const limit = Math.max(...sized.map((s) => s.width), Math.sqrt(area * aspect));
  const result = new Map<string, Point>();
  let [x, y, shelf] = [0, 0, 0];
  for (const s of sized) {
    if (x > 0 && x + s.width > limit) {
      [x, y, shelf] = [0, y + shelf + gapY, 0];
    }
    for (const [id, p] of s.part.positions) result.set(id, { x: x + p.x, y: y + p.y });
    x += s.width + gapX;
    shelf = Math.max(shelf, s.height);
  }
  return result;
}
