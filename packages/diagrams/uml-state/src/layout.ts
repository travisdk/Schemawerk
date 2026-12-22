// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  type DiagramDocument,
  type DiagramNode,
  type EdgeLayout,
  type FontSpec,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
  type TextMeasurer,
} from '@schemawerk/core';
import { ancestorsOf, stateTree, type StateTree } from './hierarchy';
import {
  GRID,
  grown,
  nodePosition,
  layoutWithLabels,
  routeEdges,
  routingOf,
  unionRects,
  type Outline,
  type RelationGeometry,
} from '@schemawerk/diagram-common';
import {
  CHOICE_NODE,
  FINAL_NODE,
  INITIAL_NODE,
  STATE_NODE,
  TRANSITION,
  TRANSITION_APPEARANCE,
} from './constants';

export const STATE_STYLE = {
  name: { size: 14, weight: 700 } satisfies FontSpec,
  activity: { size: 13, weight: 400 } satisfies FontSpec,
  paddingX: 16,
  paddingY: 9,
  nameLine: 20,
  activityLine: 18,
  minWidth: 120,
  minHeight: 44,
  radius: 14,
} as const;

/** Sammensatte tilstande: luft mellem rammen og indholdet. */
export const COMPOSITE_STYLE = {
  padding: 24,
  /** Lag (z-index) for rammer: under almindelige elementer, dybere rammer øverst. */
  zBase: -50,
} as const;

/** Hovedet i en sammensat tilstand rundes op til gitteret, så indholdet står på gitteret. */
export function compositeHeader(height: number): number {
  return Math.ceil(height / GRID) * GRID;
}

export const PSEUDO_SIZE = {
  [INITIAL_NODE]: 22,
  [FINAL_NODE]: 26,
  [CHOICE_NODE]: 32,
} as const;

export type StateNodeData =
  | {
      readonly kind: 'state';
      readonly name: string;
      readonly activities: readonly string[];
      /** Sat når tilstanden har indhold: højden af hovedet (navn og aktiviteter). */
      readonly header?: number;
    }
  | { readonly kind: 'initial' }
  | { readonly kind: 'final' }
  | { readonly kind: 'choice' };

export function stateNodeData(layout: NodeLayout): StateNodeData {
  return layout.data as unknown as StateNodeData;
}

export function relationData(layout: EdgeLayout): RelationGeometry {
  return layout.data as unknown as RelationGeometry;
}

export function activitiesOf(node: DiagramNode): string[] {
  const value = node.data.activities;
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export function measureStateNode(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; data: StateNodeData; shape: Outline['shape'] } {
  if (node.type === INITIAL_NODE || node.type === FINAL_NODE || node.type === CHOICE_NODE) {
    const size = PSEUDO_SIZE[node.type];
    const kind =
      node.type === INITIAL_NODE ? 'initial' : node.type === FINAL_NODE ? 'final' : 'choice';
    return {
      width: size,
      height: size,
      data: { kind },
      shape: kind === 'choice' ? 'diamond' : 'ellipse',
    };
  }
  const activities = activitiesOf(node);
  const widths = [
    measure(node.text || ' ', STATE_STYLE.name),
    ...activities.map((a) => measure(a, STATE_STYLE.activity)),
  ];
  const { width, height } = grown(node, {
    width: Math.max(
      STATE_STYLE.minWidth,
      Math.ceil(Math.max(...widths)) + 2 * STATE_STYLE.paddingX,
    ),
    height: Math.max(
      STATE_STYLE.minHeight,
      2 * STATE_STYLE.paddingY +
        STATE_STYLE.nameLine +
        (activities.length > 0 ? 6 + activities.length * STATE_STYLE.activityLine : 0),
    ),
  });
  return { width, height, data: { kind: 'state', name: node.text, activities }, shape: 'rect' };
}

/**
 * Tilstande placeres frit. En sammensat tilstand er en ramme om sit indhold:
 * hovedet (navn og aktiviteter) øverst, indholdet under med luft omkring.
 * Rammerne tegnes bagved, og klik i dem går igennem til indholdet.
 */
export function layoutStateDiagram(
  doc: DiagramDocument,
  options: LayoutOptions = {},
): LayoutResult {
  const tree = stateTree(doc);
  const known = doc.nodes.filter((n) =>
    [STATE_NODE, INITIAL_NODE, FINAL_NODE, CHOICE_NODE].includes(n.type),
  );
  const measured = new Map(known.map((n) => [n.id, measureStateNode(n, options.measureText)]));
  const rects = new Map<string, { x: number; y: number; width: number; height: number }>();
  const rectOf = (node: DiagramNode): { x: number; y: number; width: number; height: number } => {
    const done = rects.get(node.id);
    if (done) return done;
    const m = measured.get(node.id);
    const kids = (tree.children.get(node.id) ?? []).filter((c) => measured.has(c.id));
    let rect;
    if (!m) rect = { x: 0, y: 0, width: 0, height: 0 };
    else if (kids.length === 0) rect = { ...nodePosition(node), width: m.width, height: m.height };
    else {
      const u = unionRects(kids.map(rectOf));
      const top = compositeHeader(m.height);
      rect = {
        x: u.x - COMPOSITE_STYLE.padding,
        y: u.y - COMPOSITE_STYLE.padding - top,
        width: Math.max(m.width, u.width + 2 * COMPOSITE_STYLE.padding),
        height: top + u.height + 2 * COMPOSITE_STYLE.padding,
      };
    }
    rects.set(node.id, rect);
    return rect;
  };

  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  // Rammer først (yderste først), så SVG-eksporten tegner dem bag indholdet.
  const composites = known
    .filter((n) => (tree.children.get(n.id)?.length ?? 0) > 0)
    .sort((a, b) => (tree.depth.get(a.id) ?? 0) - (tree.depth.get(b.id) ?? 0));
  const leaves = known.filter((n) => !composites.includes(n));
  for (const node of [...composites, ...leaves]) {
    const m = measured.get(node.id);
    if (!m) continue;
    const rect = rectOf(node);
    const isComposite = composites.includes(node);
    const data: StateNodeData =
      isComposite && m.data.kind === 'state'
        ? { ...m.data, header: compositeHeader(m.height) }
        : m.data;
    nodes.set(node.id, {
      id: node.id,
      ...rect,
      ...(isComposite
        ? { zIndex: COMPOSITE_STYLE.zBase + (tree.depth.get(node.id) ?? 0), passThrough: true }
        : {}),
      data: data as unknown as Record<string, unknown>,
    });
    outlines.set(node.id, { ...rect, ...(m.shape ? { shape: m.shape } : {}) });
  }
  const edges = routeEdges(
    doc.edges,
    outlines,
    (edge) => (edge.type === TRANSITION ? TRANSITION_APPEARANCE : undefined),
    routingOf(doc),
    (edge) => passableFor(tree, edge.source, edge.target),
    LOOP_OPTIONS,
  );
  return layoutWithLabels(nodes, edges, outlines, options.measureText);
}

/** Løkker: ud af den side der er fri, og stor nok til at pilespidsen og navnet hører til dem. */
const LOOP_OPTIONS = { size: 56 } as const;

/** En forbindelse må gå igennem de rammer, der omslutter dens ender. */
function passableFor(tree: StateTree, source: string, target: string): ReadonlySet<string> {
  return new Set([...ancestorsOf(tree, source), ...ancestorsOf(tree, target)]);
}
