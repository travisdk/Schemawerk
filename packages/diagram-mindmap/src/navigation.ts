// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, LayoutResult, NodeLayout } from '@diagrammix/core';
import { mindMapNodeData } from './layout';
import { buildTree, childrenOf, findRootId } from './tree';

export type Direction = 'left' | 'right' | 'up' | 'down';

const centerY = (n: NodeLayout) => n.y + n.height / 2;

function closestByY(layout: LayoutResult, ids: readonly string[], y: number): string | null {
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const id of ids) {
    const n = layout.nodes.get(id);
    if (!n) continue;
    const distance = Math.abs(centerY(n) - y);
    if (distance < bestDistance) {
      best = id;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Finder naboen i en retning ud fra layoutet: vandret går mod forælder eller
 * børn (afhængigt af hvilken side af roden noden er på), lodret til nærmeste
 * synlige node på samme niveau og side.
 */
export function navigate(ctx: EditorContext, direction: Direction): string | null {
  const rootId = findRootId(ctx.doc);
  if (!rootId) return null;
  const current = ctx.selection ? ctx.layout.nodes.get(ctx.selection) : undefined;
  if (!current) return rootId;
  const tree = buildTree(ctx.doc);
  const data = mindMapNodeData(current);
  const y = centerY(current);

  if (direction === 'left' || direction === 'right') {
    if (current.id === rootId) {
      const branches = childrenOf(tree, rootId).filter((id) => {
        const n = ctx.layout.nodes.get(id);
        return n && mindMapNodeData(n).side === direction;
      });
      return closestByY(ctx.layout, branches, y);
    }
    const outward = data.side === direction;
    if (outward) {
      const visibleChildren = childrenOf(tree, current.id).filter((id) => ctx.layout.nodes.has(id));
      return closestByY(ctx.layout, visibleChildren, y);
    }
    return tree.parent.get(current.id) ?? null;
  }

  let best: string | null = null;
  let bestDistance = Infinity;
  for (const candidate of ctx.layout.nodes.values()) {
    const cd = mindMapNodeData(candidate);
    if (candidate.id === current.id || cd.depth !== data.depth || cd.side !== data.side) continue;
    const delta = centerY(candidate) - y;
    if ((direction === 'up' && delta >= 0) || (direction === 'down' && delta <= 0)) continue;
    if (Math.abs(delta) < bestDistance) {
      best = candidate.id;
      bestDistance = Math.abs(delta);
    }
  }
  return best;
}

/** Hvilken node der skal vælges når en node slettes: næste søskende, forrige, ellers forælder. */
export function selectionAfterDelete(ctx: EditorContext, nodeId: string): string | null {
  const tree = buildTree(ctx.doc);
  const parent = tree.parent.get(nodeId);
  if (parent === undefined) return nodeId;
  const siblings = childrenOf(tree, parent);
  const index = siblings.indexOf(nodeId);
  return siblings[index + 1] ?? siblings[index - 1] ?? parent;
}
