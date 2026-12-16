// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createId,
  insertEdge,
  insertNode,
  patchNodes,
  type DataPatch,
  type DiagramEdge,
  removeEdge,
  removeNode,
  setNodeData,
  setStyle,
  type Command,
  type DiagramDocument,
  type DiagramNode,
  type JsonObject,
  type Point,
  type Rect,
} from '@schemawerk/core';
import { rectsOverlap, snap } from './geometry';
import { t } from './messages';

/** Fri placering gemmes i node.data.x / node.data.y (øverste venstre hjørne). */
export function nodePosition(node: DiagramNode): Point {
  const x = typeof node.data.x === 'number' ? node.data.x : 0;
  const y = typeof node.data.y === 'number' ? node.data.y : 0;
  return { x, y };
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Et punkt der er endeligt (fra træk eller piletast): det rundes ikke af til gitteret. */
export interface ExactPoint extends Point {
  readonly exact: true;
}

export const exactPoint = (p: Point): ExactPoint => ({
  x: Math.round(p.x),
  y: Math.round(p.y),
  exact: true,
});

const isExact = (p: Point): p is ExactPoint => (p as ExactPoint).exact === true;

/** Flytter en node til et punkt på gitteret (eller et `ExactPoint`). null hvis den allerede står der. */
export function moveNodeTo(doc: DiagramDocument, nodeId: string, to: Point): Command | null {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) return null;
  const from = nodePosition(node);
  const x = isExact(to) ? to.x : snap(to.x);
  const y = isExact(to) ? to.y : snap(to.y);
  if (from.x === x && from.y === y && isFiniteNumber(node.data.x) && isFiniteNumber(node.data.y)) {
    return null;
  }
  return composite(t('command.move'), [
    setNodeData(nodeId, 'x', x, t('command.move')),
    setNodeData(nodeId, 'y', y, t('command.move')),
  ]);
}

/**
 * Flytter flere noder til punkter på gitteret som én kommando (ét undo-trin)
 * og i ét gennemløb af dokumentet. null hvis ingen af dem flytter sig.
 */
export function moveNodes(
  doc: DiagramDocument,
  positions: ReadonlyMap<string, Point>,
  label = t('command.arrange'),
): Command | null {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const patches = new Map<string, DataPatch>();
  for (const [id, to] of positions) {
    const node = byId.get(id);
    if (!node) continue;
    const from = nodePosition(node);
    const x = snap(to.x);
    const y = snap(to.y);
    const placed = isFiniteNumber(node.data.x) && isFiniteNumber(node.data.y);
    if (placed && from.x === x && from.y === y) continue;
    patches.set(id, { x, y });
  }
  return patches.size > 0 ? patchNodes(patches, label) : null;
}

export interface NewNode {
  readonly id?: string;
  readonly type: string;
  readonly text: string;
  readonly position: Point;
  readonly data?: JsonObject;
}

export function addFreeNode(node: NewNode): { command: Command; nodeId: string } {
  const nodeId = node.id ?? createId('n');
  const command = insertNode(
    {
      id: nodeId,
      type: node.type,
      text: node.text,
      data: { ...node.data, x: snap(node.position.x), y: snap(node.position.y) },
    },
    undefined,
    t('command.newElement'),
  );
  return { command, nodeId };
}

export interface NewEdge {
  readonly id?: string;
  readonly type: string;
  readonly source: string;
  readonly target: string;
  readonly data?: JsonObject;
}

/**
 * Forbinder to noder. Afviser som standard dubletter (samme type, samme
 * retning) og løkker til samme node; begge kan tillades med options.
 */
export function connectNodes(
  doc: DiagramDocument,
  edge: NewEdge,
  options: { readonly allowSelf?: boolean; readonly allowDuplicate?: boolean } = {},
): { command: Command; edgeId: string } | null {
  if (edge.source === edge.target && !options.allowSelf) return null;
  const ids = new Set(doc.nodes.map((n) => n.id));
  if (!ids.has(edge.source) || !ids.has(edge.target)) return null;
  const duplicate = doc.edges.some(
    (e) => e.type === edge.type && e.source === edge.source && e.target === edge.target,
  );
  if (duplicate && !options.allowDuplicate) return null;
  const edgeId = edge.id ?? createId('e');
  return {
    command: insertEdge(
      {
        id: edgeId,
        type: edge.type,
        source: edge.source,
        target: edge.target,
        data: edge.data ?? {},
      },
      undefined,
      t('command.newConnection'),
    ),
    edgeId,
  };
}

/** Sletter en node med alle dens kanter, eller en enkelt kant. */
export function deleteElement(doc: DiagramDocument, id: string): Command | null {
  const edge = doc.edges.find((e) => e.id === id);
  if (edge) {
    return composite(t('command.deleteConnection'), [
      ...(doc.styles[id] ? [setStyle(id, undefined)] : []),
      removeEdge(id),
    ]);
  }
  if (!doc.nodes.some((n) => n.id === id)) return null;
  const incident = doc.edges.filter((e) => e.source === id || e.target === id);
  return composite(t('command.delete'), [
    ...incident.flatMap((e) => [
      ...(doc.styles[e.id] ? [setStyle(e.id, undefined)] : []),
      removeEdge(e.id),
    ]),
    ...(doc.styles[id] ? [setStyle(id, undefined)] : []),
    removeNode(id),
  ]);
}

/**
 * Finder en ledig plads til et nyt element nær det ønskede punkt, så det
 * ikke lægges oven i et eksisterende.
 */
export function findFreeSpot(
  occupied: readonly Rect[],
  preferred: Point,
  size: { width: number; height: number },
): Point {
  for (let i = 0; i < 60; i++) {
    const candidate = { x: snap(preferred.x + i * 24), y: snap(preferred.y + i * 24) };
    const rect = { ...candidate, ...size };
    if (!occupied.some((r) => rectsOverlap(r, rect, 12))) return candidate;
  }
  return { x: snap(preferred.x), y: snap(preferred.y) };
}

/** Flytter en node til et andet indeks i dokumentets rækkefølge (fx deltagernes orden). */
export function reorderNode(
  doc: DiagramDocument,
  id: string,
  index: number,
  label = t('command.move'),
): Command | null {
  const from = doc.nodes.findIndex((n) => n.id === id);
  const node = doc.nodes[from];
  const to = Math.max(0, Math.min(index, doc.nodes.length - 1));
  if (!node || from === to) return null;
  return composite(label, [removeNode(id, label), insertNode(node, to, label)]);
}

/** Flytter en kant til et andet indeks i rækkefølgen (fx en beskeds plads i tiden). */
export function reorderEdge(
  doc: DiagramDocument,
  id: string,
  index: number,
  label = t('command.move'),
): Command | null {
  const from = doc.edges.findIndex((e) => e.id === id);
  const edge: DiagramEdge | undefined = doc.edges[from];
  const to = Math.max(0, Math.min(index, doc.edges.length - 1));
  if (!edge || from === to) return null;
  return composite(label, [removeEdge(id, label), insertEdge(edge, to, label)]);
}
