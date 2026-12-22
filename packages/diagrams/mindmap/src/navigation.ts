// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, LayoutResult, NodeLayout } from '@schemawerk/core';
import { mindMapNodeData } from './layout';
import { layoutOf } from './map-layout';
import { buildTree, childrenOf, findRootId, type MindMapTree } from './tree';
import { isFree } from './free';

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

const centerX = (n: NodeLayout) => n.x + n.width / 2;

/** Om noden hører til et frit emne (hvis undertræ altid ligger til højre, også i organisationsdiagrammet). */
function isLoose(ctx: EditorContext, id: string): boolean {
  const tree = buildTree(ctx.doc);
  let current: string | undefined = id;
  while (current !== undefined) {
    if (isFree(tree.nodes.get(current))) return true;
    current = tree.parent.get(current);
  }
  return false;
}

/** Den node blandt `ids` hvis midte ligger nærmest `x` (første ved lighed). */
function closestByX(layout: LayoutResult, ids: readonly string[], x: number): string | null {
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const id of ids) {
    const n = layout.nodes.get(id);
    if (n && Math.abs(centerX(n) - x) < bestDistance) {
      best = id;
      bestDistance = Math.abs(centerX(n) - x);
    }
  }
  return best;
}

/** Organisationsdiagram: nedad til barn, opad til forælder, til siderne til nærmeste på samme niveau. */
function navigateOrg(
  ctx: EditorContext,
  tree: MindMapTree,
  current: NodeLayout,
  direction: Direction,
): string | null {
  const x = centerX(current);
  if (direction === 'up') return tree.parent.get(current.id) ?? null;
  if (direction === 'down') return closestByX(ctx.layout, childrenOf(tree, current.id), x);
  const depth = mindMapNodeData(current).depth;
  const sideways = [...ctx.layout.nodes.values()]
    .filter((n) => n.id !== current.id && mindMapNodeData(n).depth === depth && !isLoose(ctx, n.id))
    .filter((n) => (direction === 'left' ? centerX(n) < x : centerX(n) > x))
    .map((n) => n.id);
  return closestByX(ctx.layout, sideways, x);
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
  if (parent === undefined)
    return tree.nodes.get(nodeId)?.data.free === true ? tree.rootId : nodeId;
  const siblings = childrenOf(tree, parent);
  const index = siblings.indexOf(nodeId);
  return siblings[index + 1] ?? siblings[index - 1] ?? parent;
}

/** Piletasterne i det valgte layout: organisationsdiagrammet har sin egen retning, resten går efter siderne. */
export function navigateMap(ctx: EditorContext, direction: Direction): string | null {
  const current = ctx.selection ? ctx.layout.nodes.get(ctx.selection) : undefined;
  if (current && layoutOf(ctx.doc) === 'org' && !isLoose(ctx, current.id)) {
    return navigateOrg(ctx, buildTree(ctx.doc), current, direction);
  }
  return navigate(ctx, direction);
}
