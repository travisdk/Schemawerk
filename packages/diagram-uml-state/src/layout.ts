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
} from '@diagrammix/core';
import {
  nodePosition,
  routeEdges,
  routingOf,
  unionRects,
  type Outline,
  type RelationGeometry,
} from '@diagrammix/uml-common';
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

export const PSEUDO_SIZE = {
  [INITIAL_NODE]: 22,
  [FINAL_NODE]: 26,
  [CHOICE_NODE]: 32,
} as const;

export type StateNodeData =
  | { readonly kind: 'state'; readonly name: string; readonly activities: readonly string[] }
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
  const width = Math.max(
    STATE_STYLE.minWidth,
    Math.ceil(Math.max(...widths)) + 2 * STATE_STYLE.paddingX,
  );
  const height = Math.max(
    STATE_STYLE.minHeight,
    2 * STATE_STYLE.paddingY +
      STATE_STYLE.nameLine +
      (activities.length > 0 ? 6 + activities.length * STATE_STYLE.activityLine : 0),
  );
  return { width, height, data: { kind: 'state', name: node.text, activities }, shape: 'rect' };
}

export function layoutStateDiagram(
  doc: DiagramDocument,
  options: LayoutOptions = {},
): LayoutResult {
  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  for (const node of doc.nodes) {
    if (![STATE_NODE, INITIAL_NODE, FINAL_NODE, CHOICE_NODE].includes(node.type)) continue;
    const { width, height, data, shape } = measureStateNode(node, options.measureText);
    const { x, y } = nodePosition(node);
    nodes.set(node.id, {
      id: node.id,
      x,
      y,
      width,
      height,
      data: data as unknown as Record<string, unknown>,
    });
    outlines.set(node.id, { x, y, width, height, ...(shape ? { shape } : {}) });
  }
  const edges = routeEdges(
    doc.edges,
    outlines,
    (edge) => (edge.type === TRANSITION ? TRANSITION_APPEARANCE : undefined),
    routingOf(doc),
  );
  return { nodes, edges, bounds: unionRects([...nodes.values()]) };
}
