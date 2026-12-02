// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Over 250 linjer bevidst: layoutet af mind map'et (træ, sider, folding og billedernes størrelse) bruger én
// beregning af nodernes mål; billedmålene hører med og splittes ikke ud.
import { hierarchy, tree as d3Tree, type HierarchyPointNode } from 'd3-hierarchy';
import {
  estimateTextWidth,
  wrapText,
  type DiagramDocument,
  type EdgeLayout,
  type FontSpec,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
  type Point,
} from '@schemawerk/core';
import { BRANCH_PALETTE, paletteColor, type Side } from './constants';
import { IMAGE_GAP, nodeImage, type NodeImage } from './image';
import {
  assignSides,
  buildTree,
  childrenOf,
  descendants,
  isCollapsed,
  type MindMapTree,
} from './tree';

export type NodeVariant = 'root' | 'branch' | 'leaf';

/** Præsentationsdata som layoutet giver nodekomponenten og SVG-eksporten. */
export interface MindMapNodeData {
  readonly variant: NodeVariant;
  readonly depth: number;
  readonly side: Side | null;
  /** Palet-id for grenens farve; null for roden. */
  readonly color: string | null;
  readonly lines: readonly string[];
  readonly empty: boolean;
  readonly font: FontSpec;
  readonly paddingX: number;
  readonly paddingY: number;
  readonly lineHeight: number;
  readonly hasChildren: boolean;
  readonly collapsed: boolean;
  readonly hiddenCount: number;
  /** Bredden der er reserveret til fold-indikatoren (0 hvis ikke foldet). */
  readonly badgeWidth: number;
  /** Billedet over teksten, hvis noden har et. */
  readonly image: NodeImage | null;
  /** Noten (detaljetekst) på emnet, eller null; vises som et mærke og ikke i layoutet. */
  readonly note: string | null;
}

export interface MindMapEdgeData {
  readonly color: string | null;
  readonly depth: number;
  readonly side: Side;
}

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
} as const;

export function lineHeightFor(font: FontSpec): number {
  return Math.round(font.size * 1.4);
}

export function variantForDepth(depth: number): NodeVariant {
  return depth === 0 ? 'root' : depth === 1 ? 'branch' : 'leaf';
}

export function mindMapNodeData(layout: NodeLayout): MindMapNodeData {
  return layout.data as unknown as MindMapNodeData;
}

export function mindMapEdgeData(layout: EdgeLayout): MindMapEdgeData {
  return layout.data as unknown as MindMapEdgeData;
}

/** Blød kubisk kurve mellem to punkter med vandrette tangenter. */
export function branchPath(s: Point, t: Point): string {
  const mx = (s.x + t.x) / 2;
  const f = (n: number) => Math.round(n * 100) / 100;
  return `M ${f(s.x)} ${f(s.y)} C ${f(mx)} ${f(s.y)} ${f(mx)} ${f(t.y)} ${f(t.x)} ${f(t.y)}`;
}

interface Sized {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly data: MindMapNodeData;
}

interface HNode {
  readonly id: string;
  readonly children: HNode[];
}

function visibleIds(tree: MindMapTree): string[] {
  const result: string[] = [];
  const visit = (id: string) => {
    result.push(id);
    if (isCollapsed(tree.nodes.get(id))) return;
    for (const child of childrenOf(tree, id)) visit(child);
  };
  visit(tree.rootId);
  return result;
}

/** Effektiv farve pr. node: grenens palette-farve, overstyret af nærmeste stil. */
function resolveColors(doc: DiagramDocument, tree: MindMapTree): Map<string, string | null> {
  const colors = new Map<string, string | null>([[tree.rootId, null]]);
  const visit = (id: string, inherited: string | null) => {
    const override = doc.styles[id]?.color;
    const color = paletteColor(override) ? (override as string) : inherited;
    colors.set(id, color);
    for (const child of childrenOf(tree, id)) visit(child, color);
  };
  childrenOf(tree, tree.rootId).forEach((id, index) => {
    visit(id, BRANCH_PALETTE[index % BRANCH_PALETTE.length]?.id ?? null);
  });
  return colors;
}

/**
 * Automatisk layout: roden i centrum, hovedgrene balanceret til venstre og højre,
 * og dybere niveauer i kolonner der vokser væk fra roden. Lodret placering
 * beregnes med d3-hierarchy's Reingold–Tilford-algoritme med nodehøjder som
 * separation, så noder på samme niveau aldrig overlapper; kolonnerne sikrer
 * at noder på forskellige niveauer heller ikke gør.
 */
export function layoutMindMap(doc: DiagramDocument, options: LayoutOptions = {}): LayoutResult {
  const measure = options.measureText ?? estimateTextWidth;
  const tree = buildTree(doc);
  const sides = assignSides(tree);
  const colors = resolveColors(doc, tree);
  const visible = visibleIds(tree);
  const depths = new Map<string, number>([[tree.rootId, 0]]);
  for (const id of visible) {
    for (const child of childrenOf(tree, id)) depths.set(child, (depths.get(id) ?? 0) + 1);
  }
  const sideOfNode = new Map<string, Side | null>([[tree.rootId, null]]);
  for (const id of visible) {
    if (id === tree.rootId) continue;
    const parent = tree.parent.get(id) as string;
    sideOfNode.set(
      id,
      parent === tree.rootId ? (sides.get(id) ?? 'right') : (sideOfNode.get(parent) ?? 'right'),
    );
  }

  const sized = new Map<string, Sized>();
  for (const id of visible) {
    const node = tree.nodes.get(id);
    if (!node) continue;
    const depth = depths.get(id) ?? 0;
    const variant = variantForDepth(depth);
    const style = VARIANT_STYLES[variant];
    const lineHeight = lineHeightFor(style.font);
    const empty = node.text.length === 0;
    const image = nodeImage(doc, node);
    // Et billede uden tekst får ingen placeholder; tekst og billede stables med et mellemrum.
    const lines =
      empty && !image
        ? ['']
        : empty
          ? []
          : wrapText(node.text, style.maxTextWidth, style.font, measure);
    const textWidth = Math.max(0, ...lines.map((l) => Math.ceil(measure(l, style.font))));
    const kids = childrenOf(tree, id);
    const collapsed = isCollapsed(node) && kids.length > 0;
    const badgeWidth = collapsed ? LAYOUT_GAPS.badge : 0;
    const imageWidth = image ? image.width + 2 * style.paddingX : 0;
    const width =
      Math.max(style.minWidth, textWidth + 2 * style.paddingX + 2, imageWidth) + badgeWidth;
    const textHeight = lines.length * lineHeight;
    const imageHeight = image ? image.height + (textHeight > 0 ? IMAGE_GAP : 0) : 0;
    const height = imageHeight + textHeight + 2 * style.paddingY;
    sized.set(id, {
      id,
      width,
      height,
      data: {
        variant,
        depth,
        side: sideOfNode.get(id) ?? null,
        color: colors.get(id) ?? null,
        lines,
        empty,
        font: style.font,
        paddingX: style.paddingX,
        paddingY: style.paddingY,
        lineHeight,
        hasChildren: kids.length > 0,
        collapsed,
        hiddenCount: collapsed ? descendants(tree, id).length : 0,
        badgeWidth,
        image,
        note: typeof node.data.note === 'string' && node.data.note !== '' ? node.data.note : null,
      },
    });
  }

  const root = sized.get(tree.rootId) as Sized;
  const nodes = new Map<string, NodeLayout>();
  nodes.set(root.id, {
    id: root.id,
    x: -root.width / 2,
    y: -root.height / 2,
    width: root.width,
    height: root.height,
    data: root.data as unknown as Record<string, unknown>,
  });

  const build = (id: string): HNode => ({
    id,
    children: isCollapsed(tree.nodes.get(id)) ? [] : childrenOf(tree, id).map(build),
  });
  const heightOf = (n: HierarchyPointNode<HNode>) => sized.get(n.data.id)?.height ?? 0;

  for (const side of ['right', 'left'] as const) {
    const branches = childrenOf(tree, tree.rootId).filter((id) => sides.get(id) === side);
    if (branches.length === 0) continue;
    const h = hierarchy<HNode>({ id: '', children: branches.map(build) });
    const laidOut = d3Tree<HNode>()
      .nodeSize([1, 1])
      .separation((a, b) => {
        const gap = a.parent === b.parent && a.depth > 1 ? LAYOUT_GAPS.sibling : LAYOUT_GAPS.group;
        return heightOf(a) / 2 + heightOf(b) / 2 + gap;
      })(h);

    const columnWidth: number[] = [];
    laidOut.each((n) => {
      if (n.depth === 0) return;
      columnWidth[n.depth] = Math.max(columnWidth[n.depth] ?? 0, sized.get(n.data.id)?.width ?? 0);
    });
    const columnStart: number[] = [0, root.width / 2 + LAYOUT_GAPS.rootColumn];
    for (let d = 2; d < columnWidth.length; d++) {
      columnStart[d] = (columnStart[d - 1] ?? 0) + (columnWidth[d - 1] ?? 0) + LAYOUT_GAPS.column;
    }
    laidOut.each((n) => {
      if (n.depth === 0) return;
      const s = sized.get(n.data.id);
      if (!s) return;
      const start = columnStart[n.depth] ?? 0;
      const x = side === 'right' ? start : -start - s.width;
      nodes.set(s.id, {
        id: s.id,
        x,
        y: n.x - s.height / 2,
        width: s.width,
        height: s.height,
        data: s.data as unknown as Record<string, unknown>,
      });
    });
  }

  const edges = new Map<string, EdgeLayout>();
  for (const edge of doc.edges) {
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    if (!source || !target) continue;
    const td = mindMapNodeData(target);
    const side: Side = td.side ?? 'right';
    edges.set(edge.id, {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourcePoint: anchorOut(source, side),
      targetPoint: anchorIn(target, side),
      data: { color: td.color, depth: td.depth, side } satisfies MindMapEdgeData,
    });
  }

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
  return { nodes, edges, bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY } };
}

/** Hvor en kant forlader en forælder mod en given side. */
function anchorOut(node: NodeLayout, side: Side): Point {
  const data = mindMapNodeData(node);
  const right = side === 'right';
  if (data.variant === 'root')
    return { x: node.x + (right ? node.width : 0), y: node.y + node.height / 2 };
  if (data.variant === 'branch')
    return { x: right ? node.x + node.width : node.x, y: node.y + node.height / 2 };
  return { x: right ? node.x + node.width : node.x, y: node.y + node.height };
}

/** Hvor en kant rammer et barn. Blade forbindes til deres understregning. */
function anchorIn(node: NodeLayout, side: Side): Point {
  const data = mindMapNodeData(node);
  const right = side === 'right';
  const x = right ? node.x : node.x + node.width;
  return data.variant === 'leaf'
    ? { x, y: node.y + node.height }
    : { x, y: node.y + node.height / 2 };
}
