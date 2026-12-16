// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { BRANCH_EDGE, ROOT_NODE, type Side } from './constants';
import { t } from './messages';
import type { MapLayout } from './map-layout';

/** Træstrukturen udledt af dokumentets noder og kanter. Børnenes rækkefølge følger kanternes. */
export interface MindMapTree {
  readonly rootId: string;
  readonly nodes: ReadonlyMap<string, DiagramNode>;
  readonly parent: ReadonlyMap<string, string>;
  readonly children: ReadonlyMap<string, readonly string[]>;
  /** Id på kanten der fører ind til en node. */
  readonly incomingEdge: ReadonlyMap<string, string>;
}

export function findRootId(doc: DiagramDocument): string | null {
  return doc.nodes.find((n) => n.type === ROOT_NODE)?.id ?? null;
}

export function buildTree(doc: DiagramDocument): MindMapTree {
  const rootId = findRootId(doc);
  if (!rootId) throw new Error(t('error.noRoot'));
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const parent = new Map<string, string>();
  const children = new Map<string, string[]>();
  const incomingEdge = new Map<string, string>();
  for (const node of doc.nodes) children.set(node.id, []);
  for (const edge of doc.edges) {
    if (edge.type !== BRANCH_EDGE) continue;
    parent.set(edge.target, edge.source);
    incomingEdge.set(edge.target, edge.id);
    children.get(edge.source)?.push(edge.target);
  }
  return { rootId, nodes, parent, children, incomingEdge };
}

export function childrenOf(tree: MindMapTree, id: string): readonly string[] {
  return tree.children.get(id) ?? [];
}

/** Alle efterkommere i dybde-først rækkefølge (uden noden selv). */
export function descendants(tree: MindMapTree, id: string): string[] {
  const result: string[] = [];
  const visit = (current: string) => {
    for (const child of childrenOf(tree, current)) {
      result.push(child);
      visit(child);
    }
  };
  visit(id);
  return result;
}

export function depthOf(tree: MindMapTree, id: string): number {
  let depth = 0;
  let current = tree.parent.get(id);
  while (current !== undefined) {
    depth++;
    current = tree.parent.get(current);
  }
  return depth;
}

export function isAncestor(tree: MindMapTree, ancestorId: string, id: string): boolean {
  let current = tree.parent.get(id);
  while (current !== undefined) {
    if (current === ancestorId) return true;
    current = tree.parent.get(current);
  }
  return false;
}

/** Hovedgrenen (barn af roden) som en node hører til; null for roden. */
export function branchOf(tree: MindMapTree, id: string): string | null {
  if (id === tree.rootId) return null;
  let current = id;
  for (;;) {
    const p = tree.parent.get(current);
    if (p === undefined || p === tree.rootId) return current;
    current = p;
  }
}

export function isCollapsed(node: DiagramNode | undefined): boolean {
  return node?.data.collapsed === true;
}

/**
 * Fordeler rodens børn på venstre og højre side. Eksplicit gemt side respekteres;
 * resten lægges på den side der har færrest grene (højre ved lighed).
 */
export function assignSides(tree: MindMapTree, layout: MapLayout = 'balanced'): Map<string, Side> {
  const sides = new Map<string, Side>();
  if (layout !== 'balanced') {
    for (const id of childrenOf(tree, tree.rootId)) sides.set(id, 'right');
    return sides;
  }
  const counts = { left: 0, right: 0 };
  const branches = childrenOf(tree, tree.rootId);
  for (const id of branches) {
    const side = tree.nodes.get(id)?.data.side;
    if (side === 'left' || side === 'right') {
      sides.set(id, side);
      counts[side]++;
    }
  }
  for (const id of branches) {
    if (sides.has(id)) continue;
    const side: Side = counts.left < counts.right ? 'left' : 'right';
    sides.set(id, side);
    counts[side]++;
  }
  return sides;
}

export function lighterSide(tree: MindMapTree, excludeId?: string): Side {
  const counts = { left: 0, right: 0 };
  for (const [id, side] of assignSides(tree)) {
    if (id !== excludeId) counts[side]++;
  }
  return counts.left < counts.right ? 'left' : 'right';
}
