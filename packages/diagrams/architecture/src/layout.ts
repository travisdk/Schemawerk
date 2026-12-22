// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  EdgeLayout,
  LayoutOptions,
  LayoutResult,
  NodeLayout,
} from '@schemawerk/core';
import {
  layoutWithLabels,
  routeEdges,
  routingOf,
  type Outline,
  type RelationGeometry,
} from '@schemawerk/diagram-common';
import { JUNCTION_NODE, RELATIONS, ZONE_NODE } from './constants';
import { measureComponent, type ComponentNodeData } from './measure';
import { ancestorsOf, childrenOf } from './model';
import { elementRects } from './zones';

export interface ZoneNodeData {
  readonly kind: 'zone';
  readonly title: string;
  readonly members: number;
  readonly color: string | null;
}

export type ArchNodeData = ComponentNodeData | ZoneNodeData;

export const archNodeData = (layout: NodeLayout): ArchNodeData =>
  layout.data as unknown as ArchNodeData;

export const relationData = (layout: EdgeLayout): RelationGeometry =>
  layout.data as unknown as RelationGeometry;

/** Komponenter placeres frit; zoner er rammer om deres indhold (yderste tegnes bagerst). */
export function layoutArchitecture(
  doc: DiagramDocument,
  options: LayoutOptions = {},
): LayoutResult {
  const rects = elementRects(doc, options.measureText);
  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  for (const node of doc.nodes) {
    const rect = rects.get(node.id);
    if (!rect) continue;
    if (node.type === ZONE_NODE) {
      const data: ZoneNodeData = {
        kind: 'zone',
        title: node.text,
        members: childrenOf(doc, node.id).length,
        color: typeof node.data.color === 'string' ? node.data.color : null,
      };
      nodes.set(node.id, {
        id: node.id,
        ...rect,
        zIndex: -100 + ancestorsOf(doc, node.id).length,
        passThrough: true,
        connectable: false,
        data: data as unknown as Record<string, unknown>,
      });
      continue;
    }
    const { data } = measureComponent(node, options.measureText);
    nodes.set(node.id, { id: node.id, ...rect, data: data as unknown as Record<string, unknown> });
    outlines.set(node.id, node.type === JUNCTION_NODE ? { ...rect, shape: 'ellipse' } : rect);
  }
  const edges = routeEdges(doc.edges, outlines, (e) => RELATIONS[e.type], routingOf(doc));
  return layoutWithLabels(nodes, edges, outlines, options.measureText);
}
