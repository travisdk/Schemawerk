// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setEdgeData,
  setNodeData,
  setNodeText,
  type Command,
  type DiagramDocument,
  type LayoutResult,
  type Point,
  type Rect,
} from '@schemawerk/core';
import {
  addFreeNode,
  connectNodes,
  deleteElement,
  containerAt,
  exactPoint,
  findFreeSpot,
  moveNodeTo,
  pushOutside,
  snap,
} from '@schemawerk/uml-common';
import {
  ACTION_NODE,
  CONTROL_FLOW,
  END_NODE,
  FLOW_END_NODE,
  LANE_NODE,
  START_NODE,
} from './constants';
import { laneBoxes, laneExtra, laneOf, layoutActivityDiagram, measureActivityNode } from './layout';
import { t } from './messages';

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
      ? (options.text ?? t('default.action'))
      : type === LANE_NODE
        ? (options.text ?? t('default.lane'))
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

/** Den svømmebane et punkt ligger i (uden hensyn til noden `exclude`). */
export function laneAt(doc: DiagramDocument, point: Point, exclude?: string): string | null {
  return containerAt({ ...point, width: 0, height: 0 }, laneBoxes(doc, exclude));
}

/** Banen et element med sit øverste venstre hjørne i `at` ville havne i. */
export function laneDroppedIn(doc: DiagramDocument, id: string, at: Point): string | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || node.type === LANE_NODE) return null;
  const { width, height } = measureActivityNode(node);
  return containerAt({ ...at, width, height }, laneBoxes(doc, id));
}

/** Udenfor en bane betyder helt udenfor: et element hænger aldrig halvt ind i den. */
function placeOutsideLanes(doc: DiagramDocument, id: string, at: Point, size: Rect): Point {
  const rect = { ...at, width: size.width, height: size.height };
  return exactPoint(pushOutside(rect, [...laneBoxes(doc, id).values()]));
}

/**
 * Flytter et element. En svømmebane flytter sine medlemmer med; andre
 * elementer skifter bane efter hvor de slippes.
 */
export function moveActivityElement(
  doc: DiagramDocument,
  id: string,
  to: Point,
  layout: LayoutResult = layoutActivityDiagram(doc),
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node) return null;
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
    // Den gemte position er banens venstre kant uden den ekstra bredde.
    const stored = { x: current.x + laneExtra(node).left, y: current.y };
    const self = moveNodeTo(doc, id, { x: stored.x + dx, y: stored.y + dy });
    return composite(t('command.moveLane'), [...(self ? [self] : []), ...moves]);
  }
  const commands: Command[] = [];
  const snapped = { x: snap(to.x), y: snap(to.y) };
  const after = laneDroppedIn(doc, id, snapped);
  const place = after === null ? placeOutsideLanes(doc, id, snapped, current) : to;
  const moved = moveNodeTo(doc, id, place);
  if (moved) commands.push(moved);
  const before = laneOf(node);
  if (before !== after) {
    const oldRect = before ? layout.nodes.get(before) : undefined;
    const oldLane = before ? doc.nodes.find((n) => n.id === before) : undefined;
    if (before && oldRect && oldLane) {
      const keep = moveNodeTo(doc, before, {
        x: oldRect.x + laneExtra(oldLane).left,
        y: oldRect.y,
      });
      if (keep) commands.push(keep);
    }
    commands.push(setNodeData(id, 'lane', after ?? undefined, t('command.move')));
  }
  return commands.length > 0 ? composite(t('command.move'), commands) : null;
}

export function deleteActivityElement(doc: DiagramDocument, id: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (node?.type !== LANE_NODE) return deleteElement(doc, id);
  const release = doc.nodes
    .filter((n) => laneOf(n) === id)
    .map((n) => setNodeData(n.id, 'lane', undefined, t('command.deleteLane')));
  const remove = deleteElement(doc, id);
  return remove ? composite(t('command.deleteLane'), [...release, remove]) : null;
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
    : setEdgeData(edgeId, 'label', wanted || undefined, t('command.editGuard'));
}

/**
 * Ændrer en banes bredde: den ønskede venstre og højre kant (fra `bounds`)
 * gemmes som ekstra luft ud over indholdet. Banen kan ikke blive smallere
 * end sit indhold; luften rundes til gitteret.
 */
export function resizeLane(doc: DiagramDocument, id: string, bounds: Rect): Command | null {
  const lane = doc.nodes.find((n) => n.id === id && n.type === LANE_NODE);
  const rect = lane ? layoutActivityDiagram(doc).nodes.get(id) : undefined;
  if (!lane || !rect) return null;
  const extra = laneExtra(lane);
  const contentLeft = rect.x + extra.left;
  const contentRight = rect.x + rect.width - extra.right;
  const left = Math.max(0, snap(contentLeft - bounds.x));
  const right = Math.max(0, snap(bounds.x + bounds.width - contentRight));
  const commands: Command[] = [];
  if (left !== extra.left)
    commands.push(setNodeData(id, 'padLeft', left || undefined, t('command.laneWidth')));
  if (right !== extra.right)
    commands.push(setNodeData(id, 'padRight', right || undefined, t('command.laneWidth')));
  return commands.length > 0 ? composite(t('command.laneWidth'), commands) : null;
}
