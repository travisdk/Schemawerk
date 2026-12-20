// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { DEFAULT_SHAPE, FLOW_EDGE, SHAPE_NODE } from './constants';
import { SHAPE_IDS, type ShapeId } from '@schemawerk/shapes';

/** Dokumentets indstillinger (fx retning) ligger i stilene under denne nøgle, ved siden af elementerne. */
export const DOCUMENT_KEY = '@document';

export type Direction = 'down' | 'right';

export const isShape = (node: DiagramNode): boolean => node.type === SHAPE_NODE;
export const isFlow = (edge: DiagramEdge): boolean => edge.type === FLOW_EDGE;

/** Figurtypen; ukendte værdier giver en proces. */
export function shapeOf(node: DiagramNode): ShapeId {
  const value = node.data.shape;
  return typeof value === 'string' && (SHAPE_IDS as readonly string[]).includes(value)
    ? (value as ShapeId)
    : DEFAULT_SHAPE;
}

/** Start og slut er terminatorer med en rolle; alt andet har ingen rolle. */
export function roleOf(node: DiagramNode): 'start' | 'end' | null {
  return node.data.role === 'start' || node.data.role === 'end' ? node.data.role : null;
}

/** Teksten på en pil. */
export function labelOf(edge: DiagramEdge): string {
  return typeof edge.data.label === 'string' ? edge.data.label : '';
}

export function directionOf(doc: DiagramDocument): Direction {
  const value = doc.styles[DOCUMENT_KEY]?.direction;
  return value === 'right' ? 'right' : 'down';
}

export const outgoingOf = (doc: DiagramDocument, id: string): DiagramEdge[] =>
  doc.edges.filter((e) => isFlow(e) && e.source === id);

export const incomingOf = (doc: DiagramDocument, id: string): DiagramEdge[] =>
  doc.edges.filter((e) => isFlow(e) && e.target === id);
