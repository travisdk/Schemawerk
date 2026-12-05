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
  type Rect,
  type TextMeasurer,
} from '@schemawerk/core';
import {
  nodePosition,
  layoutWithLabels,
  routeEdges,
  routingOf,
  unionRects,
  type Outline,
  type RelationGeometry,
} from '@schemawerk/uml-common';
import { ACTOR_NODE, SYSTEM_NODE, USECASE_NODE, USECASE_RELATIONS } from './constants';

export const USECASE_STYLE = {
  font: { size: 14, weight: 400 } satisfies FontSpec,
  line: 18,
  maxTextWidth: 150,
  paddingX: 26,
  paddingY: 14,
  minWidth: 120,
  minHeight: 52,
} as const;

export const ACTOR_STYLE = {
  font: { size: 13, weight: 600 } satisfies FontSpec,
  figureWidth: 32,
  figureHeight: 52,
  gap: 6,
  line: 16,
  maxTextWidth: 130,
  minWidth: 56,
} as const;

export const SYSTEM_STYLE = {
  font: { size: 14, weight: 700 } satisfies FontSpec,
  // Multipla af gitteret (8 px), så rammen ikke hopper når den bliver tom.
  title: 32,
  padding: 32,
  emptyWidth: 260,
  emptyHeight: 180,
} as const;

export type UseCaseNodeData =
  | { readonly kind: 'actor'; readonly lines: readonly string[] }
  | { readonly kind: 'usecase'; readonly lines: readonly string[] }
  | { readonly kind: 'system'; readonly title: string; readonly members: number };

export function useCaseNodeData(layout: NodeLayout): UseCaseNodeData {
  return layout.data as unknown as UseCaseNodeData;
}

export function relationData(layout: EdgeLayout): RelationGeometry {
  return layout.data as unknown as RelationGeometry;
}

export function systemOf(node: DiagramNode): string | null {
  return typeof node.data.system === 'string' ? node.data.system : null;
}

function lineWidth(lines: readonly string[], font: FontSpec, measure: TextMeasurer): number {
  return Math.max(0, ...lines.map((l) => Math.ceil(measure(l, font))));
}

export function measureUseCaseNode(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; data: UseCaseNodeData } {
  if (node.type === ACTOR_NODE) {
    const lines = wrapText(node.text || ' ', ACTOR_STYLE.maxTextWidth, ACTOR_STYLE.font, measure);
    return {
      width: Math.max(ACTOR_STYLE.minWidth, lineWidth(lines, ACTOR_STYLE.font, measure) + 8),
      height: ACTOR_STYLE.figureHeight + ACTOR_STYLE.gap + lines.length * ACTOR_STYLE.line,
      data: { kind: 'actor', lines },
    };
  }
  const lines = wrapText(node.text || ' ', USECASE_STYLE.maxTextWidth, USECASE_STYLE.font, measure);
  return {
    width: Math.max(
      USECASE_STYLE.minWidth,
      lineWidth(lines, USECASE_STYLE.font, measure) + 2 * USECASE_STYLE.paddingX,
    ),
    height: Math.max(
      USECASE_STYLE.minHeight,
      lines.length * USECASE_STYLE.line + 2 * USECASE_STYLE.paddingY,
    ),
    data: { kind: 'usecase', lines },
  };
}

/** En systemgrænses rektangel: omslutter medlemmerne, ellers en tom ramme på sin egen plads. */
export function systemRect(system: DiagramNode, memberRects: readonly Rect[]): Rect {
  if (memberRects.length === 0) {
    const { x, y } = nodePosition(system);
    return { x, y, width: SYSTEM_STYLE.emptyWidth, height: SYSTEM_STYLE.emptyHeight };
  }
  const u = unionRects(memberRects);
  const p = SYSTEM_STYLE.padding;
  return {
    x: u.x - p,
    y: u.y - p - SYSTEM_STYLE.title,
    width: u.width + 2 * p,
    height: u.height + 2 * p + SYSTEM_STYLE.title,
  };
}

/**
 * Aktører og use cases placeres frit; systemgrænser beregnes som ramme om
 * deres use cases (de tegnes bagved, og klik går igennem rammen).
 */
export function layoutUseCaseDiagram(
  doc: DiagramDocument,
  options: LayoutOptions & { readonly exclude?: string } = {},
): LayoutResult {
  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  const members = new Map<string, Rect[]>();
  for (const node of doc.nodes) {
    if (node.type !== ACTOR_NODE && node.type !== USECASE_NODE) continue;
    const { width, height, data } = measureUseCaseNode(node, options.measureText);
    const { x, y } = nodePosition(node);
    const layout: NodeLayout = {
      id: node.id,
      x,
      y,
      width,
      height,
      data: data as unknown as Record<string, unknown>,
    };
    nodes.set(node.id, layout);
    // Aktørens kanter klippes til selve figuren, ikke til navnets fulde bredde.
    const figure = ACTOR_STYLE.figureWidth + 16;
    outlines.set(
      node.id,
      node.type === USECASE_NODE
        ? { x, y, width, height, shape: 'ellipse' }
        : { x: x + width / 2 - figure / 2, y, width: figure, height },
    );
    const system = systemOf(node);
    if (node.type === USECASE_NODE && system && node.id !== options.exclude) {
      members.set(system, [...(members.get(system) ?? []), layout]);
    }
  }
  for (const node of doc.nodes) {
    if (node.type !== SYSTEM_NODE) continue;
    const memberRects = members.get(node.id) ?? [];
    const rect = systemRect(node, memberRects);
    nodes.set(node.id, {
      id: node.id,
      ...rect,
      zIndex: -1,
      passThrough: true,
      connectable: false,
      data: {
        kind: 'system',
        title: node.text,
        members: memberRects.length,
      } satisfies UseCaseNodeData,
    });
  }
  const edges = routeEdges(
    doc.edges,
    outlines,
    (edge) => USECASE_RELATIONS[edge.type],
    routingOf(doc),
  );
  return layoutWithLabels(nodes, edges, outlines, options.measureText);
}
