// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  type Command,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import { placementPoint, type LaneAxis } from '@schemawerk/diagram-common';
import { arrangeFlowchart } from './arrange';
import { addLane, setDirection } from './commands';
import { LANE_STYLE } from './constants';
import { flowchartLanes } from './lanes';
import { layoutFlowchart } from './layout';
import { t } from './messages';
import { directionOf, isLane, isShape } from './model';

export const hasLanes = (doc: DiagramDocument) => doc.nodes.some(isLane);

/** En ny bane kan kun lægges den anden vej, hvis der ikke er baner i forvejen. */
export const canAddLane = (doc: DiagramDocument, axis: LaneAxis) =>
  !hasLanes(doc) || flowchartLanes.axis(doc) === axis;

/** Den første bane lægges efter figurerne, så ingen figur ligger halvt inde i den. */
function firstPlace(doc: DiagramDocument, axis: LaneAxis): Point | null {
  const shapes = [...layoutFlowchart(doc).nodes.values()].filter((n) => n.zIndex === undefined);
  if (shapes.length === 0) return null;
  const left = Math.min(...shapes.map((n) => n.x));
  const top = Math.min(...shapes.map((n) => n.y));
  return axis === 'columns'
    ? { x: Math.max(...shapes.map((n) => n.x + n.width)) + 48, y: top - LANE_STYLE.title }
    : { x: left - LANE_STYLE.title, y: Math.max(...shapes.map((n) => n.y + n.height)) + 48 };
}

/** Ny bane den ønskede vej. Går den en anden vej end forløbet, vendes forløbet først. */
export function newLaneEffect(ctx: EditorContext, axis: LaneAxis): EditorEffect | null {
  if (!canAddLane(ctx.doc, axis)) return null;
  const direction = axis === 'rows' ? 'right' : 'down';
  const commands: Command[] = [];
  let doc = ctx.doc;
  if (directionOf(doc) !== direction && doc.nodes.some(isShape)) {
    const turn = setDirection(doc, direction, arrangeFlowchart(doc, direction));
    commands.push(turn);
    doc = turn.apply(doc).doc;
  } else if (directionOf(doc) !== direction) {
    const turn = setDirection(doc, direction, new Map());
    commands.push(turn);
    doc = turn.apply(doc).doc;
  }
  const count = doc.nodes.filter(isLane).length;
  const at =
    flowchartLanes.nextPlace(doc, layoutFlowchart(doc).nodes) ??
    firstPlace(doc, axis) ??
    placementPoint(ctx, { width: LANE_STYLE.emptyWidth, height: LANE_STYLE.emptyHeight });
  const added = addLane(t('default.laneNumbered', { number: count + 1 }), at);
  const tidy = flowchartLanes.withTidy(doc, added.command) ?? added.command;
  const after = tidy.apply(doc).doc;
  const shown = [...layoutFlowchart(doc).nodes].filter(([, n]) => n.zIndex === undefined);
  commands.push(tidy, ...flowchartLanes.clear(after, added.nodeId, new Map(shown)));
  return {
    command: composite(tidy.label, commands),
    select: added.nodeId,
    edit: { nodeId: added.nodeId, fresh: true },
  };
}
