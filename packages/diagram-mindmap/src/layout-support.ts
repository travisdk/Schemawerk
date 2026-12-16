// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, EdgeLayout, NodeLayout, Point, Rect } from '@schemawerk/core';
import { BRANCH_PALETTE, paletteColor, type Side } from './constants';
import { freeTopicIds } from './free';
import { mindMapNodeData, type MindMapEdgeData } from './layout-types';
import { childrenOf, type MindMapTree } from './tree';

/** Blød kubisk kurve mellem to punkter med vandrette (eller lodrette) tangenter. */
export function branchPath(s: Point, t: Point, vertical = false): string {
  const f = (n: number) => Math.round(n * 100) / 100;
  if (vertical) {
    const my = (s.y + t.y) / 2;
    return `M ${f(s.x)} ${f(s.y)} C ${f(s.x)} ${f(my)} ${f(t.x)} ${f(my)} ${f(t.x)} ${f(t.y)}`;
  }
  const mx = (s.x + t.x) / 2;
  return `M ${f(s.x)} ${f(s.y)} C ${f(mx)} ${f(s.y)} ${f(mx)} ${f(t.y)} ${f(t.x)} ${f(t.y)}`;
}

/** Effektiv farve pr. node: grenens palette-farve, overstyret af nærmeste stil. Frie emner får egne farver. */
export function resolveColors(doc: DiagramDocument, tree: MindMapTree): Map<string, string | null> {
  const colors = new Map<string, string | null>([[tree.rootId, null]]);
  const visit = (id: string, inherited: string | null) => {
    const override = doc.styles[id]?.color;
    const color = paletteColor(override) ? (override as string) : inherited;
    colors.set(id, color);
    for (const child of childrenOf(tree, id)) visit(child, color);
  };
  [...childrenOf(tree, tree.rootId), ...freeTopicIds(doc)].forEach((id, index) => {
    visit(id, BRANCH_PALETTE[index % BRANCH_PALETTE.length]?.id ?? null);
  });
  return colors;
}

/** Hvor en kant forlader en forælder mod en given side (eller nedad i organisationsdiagrammet). */
function anchorOut(node: NodeLayout, side: Side, vertical: boolean): Point {
  if (vertical) return { x: node.x + node.width / 2, y: node.y + node.height };
  const data = mindMapNodeData(node);
  const right = side === 'right';
  if (data.variant === 'root' || data.variant === 'branch')
    return { x: node.x + (right ? node.width : 0), y: node.y + node.height / 2 };
  return { x: right ? node.x + node.width : node.x, y: node.y + node.height };
}

/** Hvor en kant rammer et barn. Blade forbindes til deres understregning. */
function anchorIn(node: NodeLayout, side: Side, vertical: boolean): Point {
  if (vertical) return { x: node.x + node.width / 2, y: node.y };
  const data = mindMapNodeData(node);
  const x = side === 'right' ? node.x : node.x + node.width;
  return data.variant === 'leaf'
    ? { x, y: node.y + node.height }
    : { x, y: node.y + node.height / 2 };
}

/** Kanterne mellem de placerede noder; `vertical` er de noder hvis kant ind går lodret. */
export function buildEdges(
  doc: DiagramDocument,
  nodes: ReadonlyMap<string, NodeLayout>,
  vertical: ReadonlySet<string>,
): Map<string, EdgeLayout> {
  const edges = new Map<string, EdgeLayout>();
  for (const edge of doc.edges) {
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    if (!source || !target) continue;
    const td = mindMapNodeData(target);
    const side: Side = td.side ?? 'right';
    const down = vertical.has(edge.target);
    edges.set(edge.id, {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourcePoint: anchorOut(source, side, down),
      targetPoint: anchorIn(target, side, down),
      data: {
        color: td.color,
        depth: td.depth,
        side,
        ...(down ? { vertical: true } : {}),
      } satisfies MindMapEdgeData,
    });
  }
  return edges;
}

export function boundsOf(nodes: ReadonlyMap<string, NodeLayout>): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes.values()) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
