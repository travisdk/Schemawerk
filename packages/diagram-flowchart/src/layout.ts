// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  type DiagramDocument,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
} from '@schemawerk/core';
import {
  laneExtra,
  laneOf,
  layoutWithLabels,
  nodePosition,
  routeEdges,
  routingOf,
  type EdgeAppearance,
  type Outline,
} from '@schemawerk/uml-common';
import type { ShapeId } from '@schemawerk/shapes';
import { arrangeFlowchart } from './arrange';
import { FLOW_EDGE } from './constants';
import { flowchartLanes } from './lanes';
import { measureShape } from './measure';
import { t } from './messages';
import { colorIdOf, iconOf, isLane, isShape, outgoingOf, roleOf, shapeOf } from './model';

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

/** Det omrids pilene klippes til: romben, ellipsen eller rektanglen. */
function outlineShape(shape: ShapeId): NonNullable<Outline['shape']> {
  if (shape === 'decision') return 'diamond';
  if (shape === 'terminator' || shape === 'connector' || shape === 'ellipse') return 'ellipse';
  return 'rect';
}

/** Figurerne: hvor de står, hvor store de er, og hvad der tegnes i dem. */
function shapeNodes(doc: DiagramDocument, options: LayoutOptions) {
  const measure = options.measureText ?? estimateTextWidth;
  const unplaced = doc.nodes.some((n) => isShape(n) && n.data.x === undefined);
  const arranged = unplaced ? arrangeFlowchart(doc) : new Map();
  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  for (const node of doc.nodes) {
    if (!isShape(node)) continue;
    const shape = shapeOf(node);
    const size = measureShape(node, measure, shape);
    const at = node.data.x === undefined ? arranged.get(node.id) : undefined;
    const { x, y } = at ?? nodePosition(node);
    nodes.set(node.id, {
      id: node.id,
      x,
      y,
      width: size.width,
      height: size.height,
      data: {
        kind: 'shape',
        shape,
        role: roleOf(node),
        lines: size.lines,
        textArea: size.textArea,
        color: colorIdOf(node),
        icon: iconOf(node),
        lonely: shape === 'decision' && outgoingOf(doc, node.id).length < 2,
      },
    });
    outlines.set(node.id, {
      x,
      y,
      width: size.width,
      height: size.height,
      shape: outlineShape(shape),
    });
  }
  return { nodes, outlines };
}

/** Banerne ligger bagved og går klik igennem, undtagen på titlen og kanterne. */
function laneNodes(
  doc: DiagramDocument,
  shapes: ReadonlyMap<string, NodeLayout>,
  exclude: string | undefined,
): NodeLayout[] {
  const rects = flowchartLanes.rects(doc, shapes, exclude);
  const rows = flowchartLanes.axis(doc) === 'rows';
  return doc.nodes.filter(isLane).flatMap((lane) => {
    const rect = rects.get(lane.id);
    if (!rect) return [];
    const extra = laneExtra(lane);
    return [
      {
        id: lane.id,
        ...rect,
        zIndex: -1,
        passThrough: true,
        connectable: false,
        data: {
          kind: 'lane',
          title: lane.text,
          axis: rows ? 'rows' : 'columns',
          members: doc.nodes.filter((n) => laneOf(n) === lane.id && n.id !== exclude).length,
          minSize: (rows ? rect.height : rect.width) - extra.left - extra.right,
        },
      },
    ];
  });
}

/** Layout af et flowchart: figurerne (placeret eller arrangeret), banerne, pilene og deres tekster. */
export function layoutFlowchart(
  doc: DiagramDocument,
  options: LayoutOptions & { readonly exclude?: string } = {},
): LayoutResult {
  const { nodes, outlines } = shapeNodes(doc, options);
  for (const lane of laneNodes(doc, nodes, options.exclude)) nodes.set(lane.id, lane);
  const edges = routeEdges(
    doc.edges.filter((e) => e.type === FLOW_EDGE),
    outlines,
    (edge) => (edge.type === FLOW_EDGE ? FLOW_APPEARANCE : undefined),
    routingOf(doc),
  );
  return layoutWithLabels(nodes, edges, outlines, options.measureText);
}
