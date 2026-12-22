// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  type DiagramDocument,
  type DiagramNode,
  type FontSpec,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
} from '@schemawerk/core';
import type { Side } from './constants';
import { freePosition, freeTopicIds } from './free';
import { IMAGE_GAP, nodeImage } from './image';
import {
  LAYOUT_GAPS,
  placeFree,
  placeOrg,
  placeRoot,
  placeSides,
  type Sized,
} from './layout-place';
import { boundsOf, buildEdges, resolveColors } from './layout-support';
import { layoutOf } from './map-layout';
import { textBlockOf } from './text-block';
import {
  assignSides,
  buildTree,
  childrenOf,
  descendants,
  isCollapsed,
  type MindMapTree,
} from './tree';

export { LAYOUT_GAPS } from './layout-place';
export { branchPath } from './layout-support';
export { mindMapEdgeData, mindMapNodeData } from './layout-types';

export type { MindMapEdgeData, MindMapNodeData, NodeVariant } from './layout-types';
import type { NodeVariant } from './layout-types';

interface VariantStyle {
  readonly font: FontSpec;
  readonly paddingX: number;
  readonly paddingY: number;
  readonly maxTextWidth: number;
  readonly minWidth: number;
}

export const VARIANT_STYLES: Readonly<Record<NodeVariant, VariantStyle>> = {
  root: {
    font: { size: 18, weight: 600 },
    paddingX: 24,
    paddingY: 13,
    maxTextWidth: 240,
    minWidth: 120,
  },
  branch: {
    font: { size: 15, weight: 600 },
    paddingX: 14,
    paddingY: 8,
    maxTextWidth: 220,
    minWidth: 56,
  },
  leaf: {
    font: { size: 14, weight: 400 },
    paddingX: 8,
    paddingY: 6,
    maxTextWidth: 220,
    minWidth: 40,
  },
};

export function lineHeightFor(font: FontSpec): number {
  return Math.round(font.size * 1.4);
}

export function variantForDepth(depth: number): NodeVariant {
  return depth === 0 ? 'root' : depth === 1 ? 'branch' : 'leaf';
}

function visibleIds(tree: MindMapTree, start: string): string[] {
  const result: string[] = [];
  const visit = (id: string) => {
    result.push(id);
    if (isCollapsed(tree.nodes.get(id))) return;
    for (const child of childrenOf(tree, id)) visit(child);
  };
  visit(start);
  return result;
}

/**
 * Automatisk layout: roden i centrum, hovedgrene balanceret til venstre og højre,
 * og dybere niveauer i kolonner der vokser væk fra roden. Lodret placering
 * beregnes med d3-hierarchy's Reingold–Tilford-algoritme med nodehøjder som
 * separation, så noder på samme niveau aldrig overlapper; kolonnerne sikrer
 * at noder på forskellige niveauer heller ikke gør.
 */
interface SizeContext {
  readonly doc: DiagramDocument;
  readonly tree: MindMapTree;
  readonly measure: typeof estimateTextWidth;
  readonly depths: ReadonlyMap<string, number>;
  readonly sideOfNode: ReadonlyMap<string, Side | null>;
  readonly colors: ReadonlyMap<string, string | null>;
}

/** Størrelsen og præsentationsdata for ét synligt emne (tekst, ikoner, billede og fold-mærke). */
function sizeNode(id: string, node: DiagramNode, ctx: SizeContext): Sized {
  const { doc, tree, measure, depths, sideOfNode, colors } = ctx;
  const depth = depths.get(id) ?? 0;
  const variant = variantForDepth(depth);
  const style = VARIANT_STYLES[variant];
  const lineHeight = lineHeightFor(style.font);
  const empty = node.text.length === 0;
  const image = nodeImage(doc, node);
  const block = textBlockOf({
    doc,
    id,
    text: node.text,
    font: style.font,
    maxTextWidth: style.maxTextWidth,
    lineHeight,
    measure,
    hasImage: image !== null,
  });
  const kids = childrenOf(tree, id);
  const collapsed = isCollapsed(node) && kids.length > 0;
  const badgeWidth = collapsed ? LAYOUT_GAPS.badge : 0;
  const imageWidth = image ? image.width + 2 * style.paddingX : 0;
  const width =
    Math.max(style.minWidth, block.contentWidth + 2 * style.paddingX + 2, imageWidth) + badgeWidth;
  const textHeight = block.height;
  const imageHeight = image ? image.height + (textHeight > 0 ? IMAGE_GAP : 0) : 0;
  const height = imageHeight + textHeight + 2 * style.paddingY;
  return {
    id,
    width,
    height,
    data: {
      variant,
      depth,
      side: sideOfNode.get(id) ?? null,
      color: colors.get(id) ?? null,
      lines: block.lines,
      empty,
      font: style.font,
      paddingX: style.paddingX,
      paddingY: style.paddingY,
      lineHeight,
      hasChildren: kids.length > 0,
      collapsed,
      hiddenCount: collapsed ? descendants(tree, id).length : 0,
      hiddenDirect: collapsed ? kids.length : 0,
      badgeWidth,
      image,
      note: typeof node.data.note === 'string' && node.data.note !== '' ? node.data.note : null,
      decor: block.decor,
      firstLineWidth: block.lineWidths[0] ?? 0,
    },
  };
}

export function layoutMindMap(doc: DiagramDocument, options: LayoutOptions = {}): LayoutResult {
  const measure = options.measureText ?? estimateTextWidth;
  const mode = layoutOf(doc);
  const tree = buildTree(doc);
  const sides = assignSides(tree, mode);
  const colors = resolveColors(doc, tree);
  const free = freeTopicIds(doc);
  const visible = [tree.rootId, ...free].flatMap((start) => visibleIds(tree, start));
  const depths = new Map<string, number>([[tree.rootId, 0], ...free.map((id) => [id, 1] as const)]);
  for (const id of visible) {
    for (const child of childrenOf(tree, id)) depths.set(child, (depths.get(id) ?? 0) + 1);
  }
  const sideOfNode = new Map<string, Side | null>([[tree.rootId, null]]);
  for (const id of visible) {
    if (id === tree.rootId) continue;
    const parent = tree.parent.get(id);
    sideOfNode.set(
      id,
      parent === undefined
        ? 'right'
        : parent === tree.rootId
          ? (sides.get(id) ?? 'right')
          : (sideOfNode.get(parent) ?? 'right'),
    );
  }

  const sized = new Map<string, Sized>();
  const ctx: SizeContext = { doc, tree, measure, depths, sideOfNode, colors };
  for (const id of visible) {
    const node = tree.nodes.get(id);
    if (node) sized.set(id, sizeNode(id, node, ctx));
  }

  const nodes = new Map<string, NodeLayout>();
  const place = { tree, sized, nodes };
  placeRoot(place);
  if (mode === 'org') placeOrg(place);
  else placeSides(place, sides);
  const loose = new Set<string>();
  for (const id of free) {
    const node = tree.nodes.get(id);
    if (!node) continue;
    placeFree(place, id, freePosition(node));
    loose.add(id);
    for (const below of descendants(tree, id)) loose.add(below);
  }
  const vertical = new Set(mode === 'org' ? visible.filter((id) => !loose.has(id)) : []);
  return { nodes, edges: buildEdges(doc, nodes, vertical), bounds: boundsOf(nodes) };
}
