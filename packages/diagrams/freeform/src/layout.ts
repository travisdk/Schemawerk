// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { nodeImage } from '@schemawerk/core';
import type {
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
  EdgeLayout,
  LayoutOptions,
  LayoutResult,
  NodeLayout,
  Point,
} from '@schemawerk/core';
import { outlineKind } from '@schemawerk/shapes';
import { nodePosition, unionRects, type Outline } from '@schemawerk/diagram-common';
import { lineGeometry, pointAlong } from './line-path';
import { iconSize, measureShape } from './measure';
import { appearanceOf } from './appearance';
import {
  dashOf,
  endOf,
  groupOf,
  iconOf,
  isIcon,
  isLine,
  isLocked,
  isPoint,
  isShape,
  labelOf,
  lineKindOf,
  numberIn,
  shapeOf,
} from './model';

function pointOf(value: unknown): Point | undefined {
  const v = value as { x?: unknown; y?: unknown } | null;
  return v && typeof v.x === 'number' && typeof v.y === 'number' ? { x: v.x, y: v.y } : undefined;
}

/** Knækpunkterne på en linje (`data.via`). */
export function viaOf(edge: DiagramEdge): Point[] {
  const list = edge.data.via;
  return Array.isArray(list) ? list.flatMap((p) => pointOf(p) ?? []) : [];
}

export const anchorOf = (edge: DiagramEdge, end: 'source' | 'target'): Point | undefined =>
  pointOf(edge.data[`${end}At`]);

/** Én nodes plads og data; null for noder, typen ikke kender. */
function nodeLayout(doc: DiagramDocument, node: DiagramNode, options: LayoutOptions) {
  const { x, y } = nodePosition(node);
  const base = { group: groupOf(node), locked: isLocked(node), appearance: appearanceOf(node) };
  const placed = (width: number, height: number, data: NodeLayout['data']) => ({
    node: { id: node.id, x, y, width, height, data },
    shape: 'rect' as Outline['shape'],
  });
  if (isShape(node)) {
    const shape = shapeOf(node);
    const image = nodeImage(doc, node);
    const size = measureShape(node, options.measureText, image);
    const data = { kind: 'shape', shape, lines: size.lines, textArea: size.textArea };
    const out = placed(size.width, size.height, { ...data, icon: iconOf(node), image, ...base });
    return { ...out, shape: outlineKind(shape) };
  }
  if (isIcon(node)) {
    const size = iconSize(node);
    return placed(size, size, { kind: 'icon', icon: iconOf(node), ...base });
  }
  if (!isPoint(node)) return null;
  const out = placed(1, 1, { kind: 'point' });
  return { ...out, node: { ...out.node, passThrough: true, connectable: false } };
}

function nodeLayouts(doc: DiagramDocument, options: LayoutOptions) {
  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  for (const node of doc.nodes) {
    const out = nodeLayout(doc, node, options);
    if (!out) continue;
    const { x, y, width, height } = out.node;
    nodes.set(node.id, out.node);
    outlines.set(node.id, { x, y, width, height, shape: out.shape });
  }
  return { nodes, outlines };
}

function edgeLayout(edge: DiagramEdge, outlines: ReadonlyMap<string, Outline>): EdgeLayout | null {
  const source = outlines.get(edge.source);
  const target = outlines.get(edge.target);
  if (!source || !target) return null;
  const kind = lineKindOf(edge);
  const sourceEnd = endOf(edge, 'source');
  const targetEnd = endOf(edge, 'target');
  const geometry = lineGeometry({
    source,
    target,
    kind,
    via: viaOf(edge),
    sourceAt: anchorOf(edge, 'source'),
    targetAt: anchorOf(edge, 'target'),
    sourceEnd,
    targetEnd,
  });
  const at = numberIn(edge.data.labelAt, 0, 1, 0.5);
  const first = geometry.keys[0] as Point;
  const last = geometry.keys[geometry.keys.length - 1] as Point;
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourcePoint: first,
    targetPoint: last,
    data: {
      kind,
      path: geometry.path,
      samples: geometry.samples,
      keys: geometry.keys,
      sourceShape: geometry.sourceShape,
      targetShape: geometry.targetShape,
      dash: dashOf(edge),
      label: labelOf(edge),
      labelPoint: pointAlong(geometry.samples, at),
      appearance: appearanceOf(edge),
    },
  };
}

/** Layout af et frit diagram: alt står, hvor brugeren har lagt det; linjerne følger figurerne. */
export function layoutFreeform(doc: DiagramDocument, options: LayoutOptions = {}): LayoutResult {
  const { nodes, outlines } = nodeLayouts(doc, options);
  const edges = new Map<string, EdgeLayout>();
  for (const edge of doc.edges) {
    const laid = isLine(edge) ? edgeLayout(edge, outlines) : null;
    if (laid) edges.set(edge.id, laid);
  }
  const rects = [
    ...[...nodes.values()].filter((n) => n.data.kind !== 'point'),
    ...[...edges.values()].flatMap((e) =>
      (e.data.samples as Point[]).map((p) => ({ x: p.x, y: p.y, width: 0, height: 0 })),
    ),
  ];
  const bounds = rects.length > 0 ? unionRects(rects) : { x: 0, y: 0, width: 0, height: 0 };
  return { nodes, edges, bounds };
}
