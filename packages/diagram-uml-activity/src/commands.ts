// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setEdgeData,
  setNodeData,
  setNodeText,
  type Command,
  type DiagramDocument,
  type Point,
  type Rect,
} from '@diagrammix/core';
import {
  addFreeNode,
  connectNodes,
  deleteElement,
  findFreeSpot,
  moveNodeTo,
  snap,
} from '@diagrammix/uml-common';
import {
  ACTION_NODE,
  CONTROL_FLOW,
  END_NODE,
  FLOW_END_NODE,
  LANE_NODE,
  START_NODE,
} from './constants';
import { laneOf, layoutActivityDiagram, measureActivityNode } from './layout';

export interface AddOptions {
  readonly id?: string;
  readonly at: Point;
  readonly exact?: boolean;
  readonly text?: string;
  readonly lane?: string | null;
}

export function addActivityNode(doc: DiagramDocument, type: string, options: AddOptions) {
  const text =
    type === ACTION_NODE
      ? (options.text ?? 'Handling')
      : type === LANE_NODE
        ? (options.text ?? 'Bane')
        : '';
  const size = measureActivityNode({ id: '?', type, text, data: {} });
  const occupied = [...layoutActivityDiagram(doc).nodes.values()].filter(
    (n) => n.zIndex === undefined,
  );
  const position =
    options.exact || type === LANE_NODE ? options.at : findFreeSpot(occupied, options.at, size);
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type,
    text,
    position,
    ...(options.lane && type !== LANE_NODE ? { data: { lane: options.lane } } : {}),
  });
}

function contains(rect: Rect, p: Point): boolean {
  return (
    p.x >= rect.x && p.x <= rect.x + rect.width && p.y >= rect.y && p.y <= rect.y + rect.height
  );
}

/** Den svømmebane et punkt ligger i (uden hensyn til noden `exclude`). */
export function laneAt(doc: DiagramDocument, point: Point, exclude?: string): string | null {
  const layout = layoutActivityDiagram(doc, exclude ? { exclude } : {});
  for (const node of doc.nodes) {
    if (node.type !== LANE_NODE) continue;
    const rect = layout.nodes.get(node.id);
    if (rect && contains(rect, point)) return node.id;
  }
  return null;
}

/**
 * Flytter et element. En svømmebane flytter sine medlemmer med; andre
 * elementer skifter bane efter hvor de slippes.
 */
export function moveActivityElement(doc: DiagramDocument, id: string, to: Point): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node) return null;
  const layout = layoutActivityDiagram(doc);
  const current = layout.nodes.get(id);
  if (!current) return null;
  if (node.type === LANE_NODE) {
    const dx = snap(to.x) - snap(current.x);
    const dy = snap(to.y) - snap(current.y);
    if (dx === 0 && dy === 0) return null;
    const moves = doc.nodes
      .filter((n) => laneOf(n) === id)
      .map((n) => {
        const r = layout.nodes.get(n.id);
        return r ? moveNodeTo(doc, n.id, { x: r.x + dx, y: r.y + dy }) : null;
      })
      .filter((c): c is Command => c !== null);
    const self = moveNodeTo(doc, id, { x: current.x + dx, y: current.y + dy });
    return composite('Flyt bane', [...(self ? [self] : []), ...moves]);
  }
  const commands: Command[] = [];
  const moved = moveNodeTo(doc, id, to);
  if (moved) commands.push(moved);
  const center = { x: snap(to.x) + current.width / 2, y: snap(to.y) + current.height / 2 };
  const before = laneOf(node);
  const after = laneAt(doc, center, id);
  if (before !== after) {
    const oldRect = before ? layout.nodes.get(before) : undefined;
    if (before && oldRect) {
      const keep = moveNodeTo(doc, before, { x: oldRect.x, y: oldRect.y });
      if (keep) commands.push(keep);
    }
    commands.push(setNodeData(id, 'lane', after ?? undefined, 'Flyt'));
  }
  return commands.length > 0 ? composite('Flyt', commands) : null;
}

export function deleteActivityElement(doc: DiagramDocument, id: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (node?.type !== LANE_NODE) return deleteElement(doc, id);
  const release = doc.nodes
    .filter((n) => laneOf(n) === id)
    .map((n) => setNodeData(n.id, 'lane', undefined, 'Slet bane'));
  const remove = deleteElement(doc, id);
  return remove ? composite('Slet bane', [...release, remove]) : null;
}

export function canFlow(doc: DiagramDocument, sourceId: string, targetId: string): boolean {
  if (sourceId === targetId) return false;
  const source = doc.nodes.find((n) => n.id === sourceId);
  const target = doc.nodes.find((n) => n.id === targetId);
  if (!source || !target || source.type === LANE_NODE || target.type === LANE_NODE) return false;
  if (source.type === END_NODE || source.type === FLOW_END_NODE) return false;
  return target.type !== START_NODE;
}

export function connectFlow(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  id?: string,
  guard?: string,
): { command: Command; edgeId: string } | null {
  if (!canFlow(doc, sourceId, targetId)) return null;
  return connectNodes(doc, {
    ...(id ? { id } : {}),
    type: CONTROL_FLOW,
    source: sourceId,
    target: targetId,
    ...(guard ? { data: { label: guard } } : {}),
  });
}

export function setActivityText(doc: DiagramDocument, id: string, text: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  const name = text.replace(/\s+/g, ' ').trim();
  if (
    !node ||
    !name ||
    name === node.text ||
    (node.type !== ACTION_NODE && node.type !== LANE_NODE)
  ) {
    return null;
  }
  return setNodeText(id, name);
}

/** Sætter en kontrolflows vagt. Teksten kommer som JSON fra formularen eller som ren tekst. */
export function setGuard(doc: DiagramDocument, edgeId: string, text: string): Command | null {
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
    : setEdgeData(edgeId, 'label', wanted || undefined, 'Redigér vagt');
}
