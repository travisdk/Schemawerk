// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  setEdgeData,
  setNodeText,
  type Command,
  type DiagramDocument,
  type LayoutResult,
  type Point,
} from '@schemawerk/core';
import { addFreeNode, connectNodes, findFreeSpot, spotInLanes } from '@schemawerk/diagram-common';
import {
  ACTION_NODE,
  CONTROL_FLOW,
  END_NODE,
  FLOW_END_NODE,
  LANE_NODE,
  START_NODE,
} from './constants';
import { activityLanes, layoutActivityDiagram, measureActivityNode } from './layout';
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
  const spot =
    options.exact || type === LANE_NODE
      ? { at: options.at, lane: options.lane }
      : options.lane
        ? { at: findFreeSpot(occupied, options.at, size), lane: options.lane }
        : spotInLanes(occupied, activityLanes.boxes(doc), options.at, size);
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type,
    text,
    position: spot.at,
    ...(spot.lane && type !== LANE_NODE ? { data: { lane: spot.lane } } : {}),
  });
}

/** Den svømmebane et punkt ligger i (uden hensyn til noden `exclude`). */
export const laneAt = activityLanes.at;

/** Banen et element med sit øverste venstre hjørne i `at` ville havne i. */
export const laneDroppedIn = activityLanes.droppedIn;

/** Flytter et element; en svømmebane flytter sine medlemmer, andre skifter bane efter placeringen. */
export function moveActivityElement(
  doc: DiagramDocument,
  id: string,
  to: Point,
  layout: LayoutResult = layoutActivityDiagram(doc),
): Command | null {
  return activityLanes.move(doc, id, to, layout.nodes);
}

export const deleteActivityElement = activityLanes.remove;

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

/** Ændrer en banes bredde; banen kan ikke blive smallere end sit indhold. */
export const resizeLane = activityLanes.resize;
