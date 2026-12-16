// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { hierarchy, tree as d3Tree, type HierarchyPointNode } from 'd3-hierarchy';
import type { NodeLayout, Point } from '@schemawerk/core';
import type { Side } from './constants';
import type { MindMapNodeData } from './layout-types';
import { childrenOf, isCollapsed, type MindMapTree } from './tree';

export const LAYOUT_GAPS = {
  /** Vandret afstand fra roden til første kolonne. */
  rootColumn: 64,
  /** Vandret afstand mellem kolonner. */
  column: 44,
  /** Lodret afstand mellem søskende. */
  sibling: 10,
  /** Lodret afstand mellem hovedgrene og mellem noder med forskellige forældre. */
  group: 22,
  badge: 28,
  /** Organisationsdiagram: vandret mellem søskende og mellem grene, og lodret mellem rækker. */
  orgSibling: 18,
  orgGroup: 32,
  orgRow: 56,
} as const;

export interface Sized {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly data: MindMapNodeData;
}

interface HNode {
  readonly id: string;
  readonly children: HNode[];
}

export interface PlaceContext {
  readonly tree: MindMapTree;
  readonly sized: ReadonlyMap<string, Sized>;
  readonly nodes: Map<string, NodeLayout>;
}

const build = (tree: MindMapTree, id: string): HNode => ({
  id,
  children: isCollapsed(tree.nodes.get(id)) ? [] : childrenOf(tree, id).map((c) => build(tree, c)),
});

function put(ctx: PlaceContext, s: Sized, x: number, y: number): void {
  ctx.nodes.set(s.id, {
    id: s.id,
    x,
    y,
    width: s.width,
    height: s.height,
    data: s.data as unknown as Record<string, unknown>,
  });
}

function rootOf(ctx: PlaceContext): Sized {
  return ctx.sized.get(ctx.tree.rootId) as Sized;
}

export function placeRoot(ctx: PlaceContext): void {
  const root = rootOf(ctx);
  put(ctx, root, -root.width / 2, -root.height / 2);
}

/** Kolonnernes startpunkter (afstand fra første kolonne) ud fra den bredeste node i hver. */
function columnStarts(first: number, widths: readonly number[], gap: number): number[] {
  const starts: number[] = [0, first];
  for (let d = 2; d < widths.length; d++) {
    starts[d] = (starts[d - 1] ?? 0) + (widths[d - 1] ?? 0) + gap;
  }
  return starts;
}

function layered(
  ctx: PlaceContext,
  top: HNode,
  across: 'height' | 'width',
  gaps: { sibling: number; group: number; siblingDepth: number },
): HierarchyPointNode<HNode> {
  const size = (n: HierarchyPointNode<HNode>) => ctx.sized.get(n.data.id)?.[across] ?? 0;
  return d3Tree<HNode>()
    .nodeSize([1, 1])
    .separation((a, b) => {
      const same = a.parent === b.parent && a.depth >= gaps.siblingDepth;
      return size(a) / 2 + size(b) / 2 + (same ? gaps.sibling : gaps.group);
    })(hierarchy<HNode>(top));
}

/** Balanceret eller kun til højre: hovedgrene i kolonner væk fra roden på hver sin side. */
export function placeSides(ctx: PlaceContext, sides: ReadonlyMap<string, Side>): void {
  const { tree, sized } = ctx;
  const root = rootOf(ctx);
  for (const side of ['right', 'left'] as const) {
    const branches = childrenOf(tree, tree.rootId).filter((id) => sides.get(id) === side);
    if (branches.length === 0) continue;
    const top = { id: '', children: branches.map((b) => build(tree, b)) };
    const laidOut = layered(ctx, top, 'height', {
      sibling: LAYOUT_GAPS.sibling,
      group: LAYOUT_GAPS.group,
      siblingDepth: 2,
    });
    const widths: number[] = [];
    laidOut.each((n) => {
      if (n.depth > 0)
        widths[n.depth] = Math.max(widths[n.depth] ?? 0, sized.get(n.data.id)?.width ?? 0);
    });
    const starts = columnStarts(
      root.width / 2 + LAYOUT_GAPS.rootColumn,
      widths,
      LAYOUT_GAPS.column,
    );
    laidOut.each((n) => {
      const s = sized.get(n.data.id);
      if (n.depth === 0 || !s) return;
      const start = starts[n.depth] ?? 0;
      put(ctx, s, side === 'right' ? start : -start - s.width, n.x - s.height / 2);
    });
  }
}

/** Organisationsdiagram: roden øverst og grenene nedad i rækker. */
export function placeOrg(ctx: PlaceContext): void {
  const { tree, sized } = ctx;
  const root = rootOf(ctx);
  const branches = childrenOf(tree, tree.rootId);
  if (branches.length === 0) return;
  const top = { id: '', children: branches.map((b) => build(tree, b)) };
  const laidOut = layered(ctx, top, 'width', {
    sibling: LAYOUT_GAPS.orgSibling,
    group: LAYOUT_GAPS.orgGroup,
    siblingDepth: 2,
  });
  const heights: number[] = [];
  laidOut.each((n) => {
    if (n.depth > 0)
      heights[n.depth] = Math.max(heights[n.depth] ?? 0, sized.get(n.data.id)?.height ?? 0);
  });
  const rows = columnStarts(root.height / 2 + LAYOUT_GAPS.orgRow, heights, LAYOUT_GAPS.orgRow);
  laidOut.each((n) => {
    const s = sized.get(n.data.id);
    if (n.depth > 0 && s) put(ctx, s, n.x - s.width / 2, rows[n.depth] ?? 0);
  });
}

/** Et frit emne med sit undertræ: emnet på sin plads og børnene i kolonner til højre for det. */
export function placeFree(ctx: PlaceContext, id: string, at: Point): void {
  const s = ctx.sized.get(id);
  if (!s) return;
  const laidOut = layered(ctx, build(ctx.tree, id), 'height', {
    sibling: LAYOUT_GAPS.sibling,
    group: LAYOUT_GAPS.group,
    siblingDepth: 1,
  });
  const widths: number[] = [];
  laidOut.each((n) => {
    widths[n.depth] = Math.max(widths[n.depth] ?? 0, ctx.sized.get(n.data.id)?.width ?? 0);
  });
  const starts = [at.x];
  for (let d = 1; d < widths.length; d++) {
    starts[d] = (starts[d - 1] ?? 0) + (widths[d - 1] ?? 0) + LAYOUT_GAPS.column;
  }
  const shift = at.y + s.height / 2 - laidOut.x;
  laidOut.each((n) => {
    const m = ctx.sized.get(n.data.id);
    if (m) put(ctx, m, starts[n.depth] ?? at.x, n.x + shift - m.height / 2);
  });
}
