// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  type DiagramDocument,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
  type Point,
  type TextMeasurer,
} from '@schemawerk/core';
import {
  layoutWithLabels,
  nodePosition,
  routeEdges,
  routingOf,
  type EdgeAppearance,
  type Outline,
} from '@schemawerk/uml-common';
import { fitShape, shapeTextArea, type ShapeId } from '@schemawerk/shapes';
import { arrangeFlowchart } from './arrange';
import { FLOW_EDGE, SHAPE_FONT } from './constants';
import { directionOf, isShape, roleOf, shapeOf } from './model';
import { t } from './messages';

/** Udseendet af en pil: ret pil ved enden, og teksten på den. */
export const FLOW_APPEARANCE: EdgeAppearance = {
  style: {
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'arrow',
    labels: 'name',
    labelCaption: t('edge.label'),
  },
};

export const SHAPE_STYLE = {
  font: SHAPE_FONT,
  lineHeight: 18,
  minWidth: 110,
  minHeight: 48,
  padding: 12,
  maxTextWidth: 180,
} as const;

/** Størrelsen og linjerne for en figur; en valgt størrelse (data.width/height) må ikke gøre den mindre. */
export function measureShape(
  node: { readonly text: string; readonly data: Readonly<Record<string, unknown>> },
  shape: ShapeId,
  measure: TextMeasurer = estimateTextWidth,
) {
  const fitted = fitShape(shape, node.text || ' ', { ...SHAPE_STYLE, measure });
  const given = (key: string) => {
    const v = node.data[key];
    return typeof v === 'number' && Number.isFinite(v) ? v : 0;
  };
  return {
    width: Math.max(fitted.width, given('width')),
    height: Math.max(fitted.height, given('height')),
    lines: fitted.lines,
  };
}

/** Det omrids pilene klippes til: romben, ellipsen eller rektanglen. */
function outlineShape(shape: ShapeId): Outline['shape'] {
  if (shape === 'decision') return 'diamond';
  if (shape === 'terminator' || shape === 'connector' || shape === 'ellipse') return 'ellipse';
  return 'rect';
}

/** Layout af et flowchart: figurerne (placeret eller arrangeret), pilene og deres tekster. */
export function layoutFlowchart(doc: DiagramDocument, options: LayoutOptions = {}): LayoutResult {
  const measure = options.measureText ?? estimateTextWidth;
  const sizes = new Map<string, { width: number; height: number }>();
  const lines = new Map<string, readonly string[]>();
  const shapes = new Map<string, ShapeId>();
  for (const node of doc.nodes) {
    if (!isShape(node)) continue;
    const shape = shapeOf(node);
    const m = measureShape(node, shape, measure);
    sizes.set(node.id, { width: m.width, height: m.height });
    lines.set(node.id, m.lines);
    shapes.set(node.id, shape);
  }
  const arranged = arrangeFlowchart(doc, sizes, directionOf(doc));
  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  for (const node of doc.nodes) {
    const size = sizes.get(node.id);
    const shape = shapes.get(node.id);
    if (!size || !shape) continue;
    const stored = nodePosition(node);
    const placed = node.data.x !== undefined && node.data.y !== undefined;
    const at: Point = placed ? stored : (arranged.get(node.id) ?? stored);
    nodes.set(node.id, {
      id: node.id,
      x: at.x,
      y: at.y,
      width: size.width,
      height: size.height,
      data: {
        shape,
        role: roleOf(node),
        lines: lines.get(node.id) ?? [],
        textArea: shapeTextArea(shape, size.width, size.height),
      },
    });
    outlines.set(node.id, {
      x: at.x,
      y: at.y,
      width: size.width,
      height: size.height,
      shape: outlineShape(shape),
    });
  }
  const edges = routeEdges(
    doc.edges.filter((e) => e.type === FLOW_EDGE),
    outlines,
    (edge) => (edge.type === FLOW_EDGE ? FLOW_APPEARANCE : undefined),
    routingOf(doc),
  );
  return layoutWithLabels(nodes, edges, outlines, options.measureText);
}
