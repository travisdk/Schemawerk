// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { SHAPE_IDS, type ShapeId } from '@schemawerk/shapes';
import { colorOf, type ColorId } from '@schemawerk/diagram-common';
import { DEFAULT_SHAPE, DOCUMENT_KEY, FLOW_EDGE, LANE_NODE, SHAPE_NODE } from './constants';

export type Direction = 'down' | 'right';

export const isShape = (node: DiagramNode): boolean => node.type === SHAPE_NODE;
export const isLane = (node: DiagramNode): boolean => node.type === LANE_NODE;
export const isFlow = (edge: DiagramEdge): boolean => edge.type === FLOW_EDGE;

export const isShapeId = (value: unknown): value is ShapeId =>
  typeof value === 'string' && (SHAPE_IDS as readonly string[]).includes(value);

/** Figurtypen; ukendte værdier giver en proces. */
export function shapeOf(node: DiagramNode): ShapeId {
  return isShapeId(node.data.shape) ? node.data.shape : DEFAULT_SHAPE;
}

/** Start og slut er terminatorer med en rolle; alt andet har ingen rolle. */
export function roleOf(node: DiagramNode): 'start' | 'end' | null {
  return node.data.role === 'start' || node.data.role === 'end' ? node.data.role : null;
}

/** Elementets ikon (`lucide:…` eller `tabler:…`); null uden ikon. */
export function iconOf(node: DiagramNode): string | null {
  return typeof node.data.icon === 'string' && node.data.icon ? node.data.icon : null;
}

export const colorIdOf = (node: DiagramNode): ColorId | null => colorOf(node.data.color);

/** Teksten på en pil. */
export function labelOf(edge: DiagramEdge): string {
  return typeof edge.data.label === 'string' ? edge.data.label : '';
}

export function directionOf(doc: DiagramDocument): Direction {
  return doc.styles[DOCUMENT_KEY]?.direction === 'right' ? 'right' : 'down';
}

export const outgoingOf = (doc: DiagramDocument, id: string): DiagramEdge[] =>
  doc.edges.filter((e) => isFlow(e) && e.source === id);

export const incomingOf = (doc: DiagramDocument, id: string): DiagramEdge[] =>
  doc.edges.filter((e) => isFlow(e) && e.target === id);
