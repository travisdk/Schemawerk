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
  grown,
  nodePosition,
  wrapWidth,
  layoutWithLabels,
  routeEdges,
  routingOf,
  unionRects,
  type Outline,
  type RelationGeometry,
} from '@schemawerk/diagram-common';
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
  | { readonly kind: 'actor'; readonly lines: readonly string[]; readonly figure: number }
  | { readonly kind: 'usecase'; readonly lines: readonly string[] }
  | { readonly kind: 'system'; readonly title: string; readonly members: number };

export function useCaseNodeData(layout: NodeLayout): UseCaseNodeData {
  return layout.data as unknown as UseCaseNodeData;
}

export function relationData(layout: EdgeLayout): RelationGeometry {
  return layout.data as unknown as RelationGeometry;
}

/** Figurens bredde ved en given højde. */
export const actorWidth = (height: number) =>
  (height * ACTOR_STYLE.figureWidth) / ACTOR_STYLE.figureHeight;

/** Ekstra luft en systemgrænse har på hver side (brugeren har trukket i kanten). */
export function systemPadding(system: DiagramNode) {
  const value = (key: string) => {
    const v = system.data[key];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  };
  return {
    left: value('padLeft'),
    right: value('padRight'),
    top: value('padTop'),
    bottom: value('padBottom'),
  };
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
    return measureActor(node, measure);
  }
  const max = wrapWidth(
    node,
    USECASE_STYLE.maxTextWidth,
    2 * USECASE_STYLE.paddingX,
    USECASE_STYLE.font,
    measure,
  );
  const lines = wrapText(node.text || ' ', max, USECASE_STYLE.font, measure);
  const size = grown(node, {
    width: Math.max(
      USECASE_STYLE.minWidth,
      lineWidth(lines, USECASE_STYLE.font, measure) + 2 * USECASE_STYLE.paddingX,
    ),
    height: Math.max(
      USECASE_STYLE.minHeight,
      lines.length * USECASE_STYLE.line + 2 * USECASE_STYLE.paddingY,
    ),
  });
  return { ...size, data: { kind: 'usecase', lines } };
}

/** En aktør: figuren fylder den højde og bredde, navnet ikke bruger. */
function measureActor(node: DiagramNode, measure: TextMeasurer) {
  const { font, figureWidth, figureHeight, gap, line, minWidth } = ACTOR_STYLE;
  const max = wrapWidth(node, ACTOR_STYLE.maxTextWidth, 8, font, measure);
  const lines = wrapText(node.text || ' ', max, font, measure);
  const below = gap + lines.length * line;
  const size = grown(node, {
    width: Math.max(minWidth, lineWidth(lines, font, measure) + 8),
    height: figureHeight + below,
  });
  const fitting = Math.min(size.height - below, (size.width * figureHeight) / figureWidth);
  const figure = Math.max(figureHeight, fitting);
  return { ...size, data: { kind: 'actor' as const, lines, figure } };
}

/** En systemgrænses rektangel: omslutter medlemmerne, ellers en tom ramme på sin egen plads. */
export function systemRect(system: DiagramNode, memberRects: readonly Rect[]): Rect {
  const content = contentRect(system, memberRects);
  const extra = systemPadding(system);
  return {
    x: content.x - extra.left,
    y: content.y - extra.top,
    width: content.width + extra.left + extra.right,
    height: content.height + extra.top + extra.bottom,
  };
}

/** Rammen uden den ekstra luft. */
function contentRect(system: DiagramNode, memberRects: readonly Rect[]): Rect {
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

/** Systemgrænsernes rektangler (uden `exclude`s bidrag), uden at beregne relationer og tekster. */
export function systemRects(doc: DiagramDocument, exclude?: string): Map<string, Rect> {
  const members = new Map<string, Rect[]>();
  for (const node of doc.nodes) {
    const system = systemOf(node);
    if (node.type !== USECASE_NODE || !system || node.id === exclude) continue;
    const { width, height } = measureUseCaseNode(node);
    const { x, y } = nodePosition(node);
    members.set(system, [...(members.get(system) ?? []), { x, y, width, height }]);
  }
  const rects = new Map<string, Rect>();
  for (const node of doc.nodes) {
    if (node.type === SYSTEM_NODE) rects.set(node.id, systemRect(node, members.get(node.id) ?? []));
  }
  return rects;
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
    const figure = data.kind === 'actor' ? actorWidth(data.figure) + 16 : 0;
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
