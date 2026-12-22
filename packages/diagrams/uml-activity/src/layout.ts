// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  wrapText,
  type DiagramDocument,
  type DiagramNode,
  type EdgeLayout,
  type FontSpec,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
  type TextMeasurer,
} from '@schemawerk/core';
import {
  grown,
  nodePosition,
  wrapWidth,
  layoutWithLabels,
  routeEdges,
  routingOf,
  createLanes,
  laneExtra,
  laneOf,
  type Outline,
  type RelationGeometry,
} from '@schemawerk/diagram-common';
import {
  ACTION_NODE,
  BAR_NODE,
  CONTROL_FLOW,
  DECISION_NODE,
  END_NODE,
  FLOW_APPEARANCE,
  FLOW_END_NODE,
  LANE_NODE,
  START_NODE,
} from './constants';
import { t } from './messages';

export const ACTION_STYLE = {
  font: { size: 14, weight: 400 } satisfies FontSpec,
  line: 18,
  maxTextWidth: 170,
  paddingX: 18,
  paddingY: 11,
  minWidth: 110,
  minHeight: 40,
  radius: 16,
} as const;

export const LANE_STYLE = {
  font: { size: 14, weight: 700 } satisfies FontSpec,
  title: 32,
  padding: 32,
  emptyWidth: 220,
  emptyHeight: 320,
} as const;

export const SIZES = {
  [START_NODE]: { width: 22, height: 22 },
  [END_NODE]: { width: 26, height: 26 },
  [FLOW_END_NODE]: { width: 24, height: 24 },
  [DECISION_NODE]: { width: 36, height: 36 },
  [BAR_NODE]: { width: 120, height: 8 },
} as const;

export type ActivityNodeData =
  | { readonly kind: 'action'; readonly lines: readonly string[] }
  | { readonly kind: 'start' }
  | { readonly kind: 'end' }
  | { readonly kind: 'flow-end' }
  | { readonly kind: 'decision' }
  | { readonly kind: 'bar' }
  | {
      readonly kind: 'lane';
      readonly title: string;
      readonly members: number;
      /** Den mindste bredde (uden ekstra luft) – banen kan ikke gøres smallere. */
      readonly minWidth: number;
    };

export function activityNodeData(layout: NodeLayout): ActivityNodeData {
  return layout.data as unknown as ActivityNodeData;
}

export function relationData(layout: EdgeLayout): RelationGeometry {
  return layout.data as unknown as RelationGeometry;
}

const KIND: Record<string, ActivityNodeData['kind']> = {
  [START_NODE]: 'start',
  [END_NODE]: 'end',
  [FLOW_END_NODE]: 'flow-end',
  [DECISION_NODE]: 'decision',
  [BAR_NODE]: 'bar',
};

export function measureActivityNode(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; data: ActivityNodeData; shape: Outline['shape'] } {
  if (node.type === ACTION_NODE) {
    const max = wrapWidth(
      node,
      ACTION_STYLE.maxTextWidth,
      2 * ACTION_STYLE.paddingX,
      ACTION_STYLE.font,
      measure,
    );
    const lines = wrapText(node.text || ' ', max, ACTION_STYLE.font, measure);
    const textWidth = Math.max(0, ...lines.map((l) => Math.ceil(measure(l, ACTION_STYLE.font))));
    return {
      ...grown(node, {
        width: Math.max(ACTION_STYLE.minWidth, textWidth + 2 * ACTION_STYLE.paddingX),
        height: Math.max(
          ACTION_STYLE.minHeight,
          lines.length * ACTION_STYLE.line + 2 * ACTION_STYLE.paddingY,
        ),
      }),
      data: { kind: 'action', lines },
      shape: 'rect',
    };
  }
  const size = SIZES[node.type as keyof typeof SIZES] ?? { width: 24, height: 24 };
  const kind = KIND[node.type] ?? 'start';
  return {
    ...size,
    data: { kind } as ActivityNodeData,
    shape: kind === 'decision' ? 'diamond' : kind === 'bar' ? 'rect' : 'ellipse',
  };
}

const isFlowNode = (node: DiagramNode): boolean => node.type in KIND || node.type === ACTION_NODE;

/** Aktivitetsdiagrammets svømmebaner: altid lodrette, bygget på de fælles banerregler. */
export const activityLanes = createLanes({
  laneType: LANE_NODE,
  style: LANE_STYLE,
  isMember: isFlowNode,
  size: (node) => measureActivityNode(node),
  axis: () => 'columns',
  labels: {
    move: t('command.move'),
    moveLane: t('command.moveLane'),
    deleteLane: t('command.deleteLane'),
    laneWidth: t('command.laneWidth'),
    arrangeLanes: t('command.arrangeLanes'),
  },
});

export { laneExtra, laneOf };

export function layoutActivityDiagram(
  doc: DiagramDocument,
  options: LayoutOptions & { readonly exclude?: string } = {},
): LayoutResult {
  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  for (const node of doc.nodes) {
    if (node.type === LANE_NODE || !isFlowNode(node)) continue;
    const { width, height, data, shape } = measureActivityNode(node, options.measureText);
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
  const lanes = activityLanes.rects(doc, nodes, options.exclude);
  for (const lane of doc.nodes) {
    const rect = lanes.get(lane.id);
    if (!rect) continue;
    const members = doc.nodes.filter(
      (n) => laneOf(n) === lane.id && n.id !== options.exclude,
    ).length;
    nodes.set(lane.id, {
      id: lane.id,
      ...rect,
      zIndex: -1,
      passThrough: true,
      connectable: false,
      data: {
        kind: 'lane',
        title: lane.text,
        members,
        minWidth: rect.width - laneExtra(lane).left - laneExtra(lane).right,
      } satisfies ActivityNodeData,
    });
  }
  const edges = routeEdges(
    doc.edges,
    outlines,
    (edge) => (edge.type === CONTROL_FLOW ? FLOW_APPEARANCE : undefined),
    routingOf(doc),
  );
  return layoutWithLabels(nodes, edges, outlines, options.measureText);
}
