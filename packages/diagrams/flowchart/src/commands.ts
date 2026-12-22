// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  patchNodes,
  setEdgeData,
  setNodeData,
  setNodeText,
  setStyle,
  type Command,
  type DiagramDocument,
  type Point,
} from '@schemawerk/core';
import {
  addFreeNode,
  connectNodes,
  exactPoint,
  moveNodes,
  moveNodeTo,
  type ColorId,
} from '@schemawerk/diagram-common';
import type { ShapeId } from '@schemawerk/shapes';
import { FLOW_EDGE, LANE_NODE, SHAPE_NODE, DOCUMENT_KEY } from './constants';
import { t } from './messages';
import { iconOf, isLane, isShape, shapeOf, type Direction } from './model';

export interface ShapeOptions {
  readonly role?: 'start' | 'end' | null;
  readonly lane?: string | null;
  readonly id?: string;
}

/** Ny figur på et punkt (øverste venstre hjørne), med rolle for start og slut. */
export function addShape(
  shape: ShapeId,
  text: string,
  position: Point,
  options: ShapeOptions = {},
): { command: Command; nodeId: string } {
  const { role, lane, id } = options;
  return addFreeNode({
    ...(id ? { id } : {}),
    type: SHAPE_NODE,
    text,
    position,
    data: { shape, ...(role ? { role } : {}), ...(lane ? { lane } : {}) },
  });
}

export function addLane(text: string, position: Point, id?: string) {
  return addFreeNode({ ...(id ? { id } : {}), type: LANE_NODE, text, position });
}

/** Pil mellem to figurer (ikke baner). Teksten er valgfri. */
export function connectFlow(
  doc: DiagramDocument,
  source: string,
  target: string,
  label: string | null = null,
  id?: string,
): { command: Command; edgeId: string } | null {
  const ends = [source, target].map((end) => doc.nodes.find((n) => n.id === end));
  if (source === target || !ends.every((n) => n && isShape(n))) return null;
  const data: { label?: string } = label ? { label } : {};
  return connectNodes(
    doc,
    { ...(id ? { id } : {}), type: FLOW_EDGE, source, target, data },
    { allowDuplicate: true },
  );
}

export function setShapeKind(doc: DiagramDocument, nodeId: string, shape: ShapeId): Command | null {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node || !isShape(node) || shapeOf(node) === shape) return null;
  return patchNodes(new Map([[nodeId, { shape }]]), t('command.setShape'));
}

export function setShapeText(doc: DiagramDocument, id: string, text: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  // Banens navn er på én linje; en figurs tekst må have linjeskift.
  const value = node && isLane(node) ? text.replace(/\s+/g, ' ').trim() : text.trim();
  if (!node || !value || value === node.text) return null;
  return setNodeText(id, value);
}

/** Teksten på en pil. Den kommer som JSON fra pilens formular eller som ren tekst. */
export function setArrowText(doc: DiagramDocument, edgeId: string, text: string): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  let label = text;
  try {
    const parsed = JSON.parse(text) as { label?: unknown };
    if (typeof parsed.label === 'string') label = parsed.label;
  } catch {
    // ren tekst
  }
  const wanted = label.replace(/\s+/g, ' ').trim();
  const current = typeof edge.data.label === 'string' ? edge.data.label : '';
  return wanted === current
    ? null
    : setEdgeData(edgeId, 'label', wanted || undefined, t('command.setLabel'));
}

export function setShapeColor(
  doc: DiagramDocument,
  id: string,
  color: ColorId | null,
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || !isShape(node) || (node.data.color ?? null) === color) return null;
  return setNodeData(id, 'color', color ?? undefined, t('command.color'));
}

export function setShapeIcon(doc: DiagramDocument, id: string, ref: string | null): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || !isShape(node) || iconOf(node) === ref) return null;
  return setNodeData(id, 'icon', ref ?? undefined, t('command.icon'));
}

/**
 * Gemmer en automatisk placering. Med baner gemmes positionerne nøjagtigt, så banerne bliver stående
 * kant mod kant; ellers rundes de til gitteret.
 */
export function placeCommand(
  doc: DiagramDocument,
  positions: ReadonlyMap<string, Point>,
): Command | null {
  if (!doc.nodes.some(isLane)) return moveNodes(doc, positions, t('command.arrange'));
  const moves = [...positions].flatMap(([id, p]) => moveNodeTo(doc, id, exactPoint(p)) ?? []);
  return moves.length > 0 ? composite(t('command.arrange'), moves) : null;
}

/** Retningen for hele diagrammet, og en omlægning af figurerne efter den. */
export function setDirection(
  doc: DiagramDocument,
  direction: Direction,
  positions: ReadonlyMap<string, Point>,
): Command {
  const current = doc.styles[DOCUMENT_KEY] ?? {};
  const style = setStyle(DOCUMENT_KEY, { ...current, direction }, t('command.setDirection'));
  const moved = placeCommand(doc, positions);
  return composite(t('command.setDirection'), moved ? [style, moved] : [style]);
}
