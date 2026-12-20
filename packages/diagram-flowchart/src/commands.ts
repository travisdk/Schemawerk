// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setEdgeData,
  setStyle,
  type Command,
  type DiagramDocument,
  type Point,
} from '@schemawerk/core';
import { addFreeNode, connectNodes, moveNodes } from '@schemawerk/uml-common';
import type { ShapeId } from '@schemawerk/shapes';
import { t } from './messages';
import { FLOW_EDGE, SHAPE_NODE } from './constants';
import { DOCUMENT_KEY, type Direction } from './model';
import { patchNodes } from '@schemawerk/core';

/** Ny figur på et punkt (øverste venstre hjørne), med rolle for start og slut. */
export function addShape(
  shape: ShapeId,
  text: string,
  position: Point,
  role: 'start' | 'end' | null = null,
): { command: Command; nodeId: string } {
  return addFreeNode({
    type: SHAPE_NODE,
    text,
    position,
    data: { shape, ...(role ? { role } : {}) },
  });
}

/**
 * Pil mellem to figurer. En pil ud fra en beslutning får teksten «Ja» første gang og «Nej» den næste,
 * så de to grene er tydelige; ellers er der ingen tekst.
 */
export function connectFlow(
  doc: DiagramDocument,
  source: string,
  target: string,
  label: string | null = null,
): { command: Command; edgeId: string } | null {
  const data: { label?: string } = label ? { label } : {};
  return connectNodes(doc, { type: FLOW_EDGE, source, target, data }, { allowDuplicate: true });
}

export function setShapeKind(doc: DiagramDocument, nodeId: string, shape: ShapeId): Command | null {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node || node.data.shape === shape) return null;
  return patchNodes(new Map([[nodeId, { shape }]]), t('command.setShape'));
}

export function setArrowText(doc: DiagramDocument, edgeId: string, text: string): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge || edge.data.label === text) return null;
  return setEdgeData(edgeId, 'label', text, t('command.setLabel'));
}

/** Retningen for hele diagrammet, og en omlægning af figurerne efter den. */
export function setDirection(
  doc: DiagramDocument,
  direction: Direction,
  positions: ReadonlyMap<string, Point>,
): Command | null {
  const current = doc.styles[DOCUMENT_KEY] ?? {};
  const style = setStyle(DOCUMENT_KEY, { ...current, direction }, t('command.setDirection'));
  const moved = moveNodes(doc, positions, t('command.arrange'));
  return composite(t('command.setDirection'), moved ? [style, moved] : [style]);
}
