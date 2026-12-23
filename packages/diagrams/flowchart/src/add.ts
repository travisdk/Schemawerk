// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { flowchartLanes } from './lanes';
import {
  composite,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type Rect,
} from '@schemawerk/core';
import {
  findFreeSpot,
  laneOf,
  placementPoint,
  selectedNode,
  spotInLanes,
} from '@schemawerk/diagram-common';
import type { ShapeId } from '@schemawerk/shapes';
import { addShape, connectFlow } from './commands';
import { LANE_STYLE } from './constants';
import { measureShape } from './measure';
import { t } from './messages';
import { directionOf, isLane, isShape, outgoingOf, roleOf, shapeOf } from './model';

/** Teksten en ny figur begynder med. */
export function defaultText(shape: ShapeId, role: 'start' | 'end' | null): string {
  if (role === 'start') return t('default.start');
  if (role === 'end') return t('default.end');
  if (shape === 'decision') return t('default.decision');
  if (shape === 'document' || shape === 'multi-document') return t('default.document');
  if (shape === 'database') return t('default.database');
  if (shape === 'io') return t('default.io');
  if (shape === 'annotation') return t('default.annotation');
  return t('default.process');
}

/**
 * Teksten på den næste pil ud fra en beslutning: første gang «Ja», anden gang «Nej». Andre figurer
 * og flere grene får ingen tekst, medmindre man selv skriver den.
 */
export function labelForNew(doc: DiagramDocument, source: string): string | null {
  const node = doc.nodes.find((n) => n.id === source);
  if (!node || !isShape(node) || shapeOf(node) !== 'decision') return null;
  const count = outgoingOf(doc, source).length;
  if (count === 0) return t('relation.yes');
  if (count === 1) return t('relation.no');
  return null;
}

/** Hvor den nye figur skal stå: efter den valgte, inde i den valgte bane, eller midt i udsnittet. */
function positionFor(ctx: EditorContext, size: { width: number; height: number }) {
  const from = selectedNode(ctx);
  const rect: Rect | undefined = from ? ctx.layout.nodes.get(from.id) : undefined;
  if (!from || !rect) return placementPoint(ctx, size);
  const right = directionOf(ctx.doc) === 'right';
  if (isLane(from)) {
    return {
      x: rect.x + LANE_STYLE.padding,
      y: rect.y + rect.height - LANE_STYLE.padding - size.height,
    };
  }
  const at = right
    ? { x: rect.x + rect.width + 64, y: rect.y + rect.height / 2 - size.height / 2 }
    : { x: rect.x + rect.width / 2 - size.width / 2, y: rect.y + rect.height + 48 };
  return at;
}

const figuresOf = (ctx: EditorContext) =>
  [...ctx.layout.nodes.values()].filter((n) => n.zIndex === undefined);

/**
 * Ny figur efter den valgte, i samme bane og forbundet med en pil, så forløbet kan bygges med
 * tastaturet. En pil går aldrig ud fra en slut.
 */
export function addAfter(
  ctx: EditorContext,
  shape: ShapeId,
  role: 'start' | 'end' | null = null,
): EditorEffect {
  const from = selectedNode(ctx);
  const lane = from ? (isLane(from) ? from.id : laneOf(from)) : null;
  const text = defaultText(shape, role);
  const size = measureShape({ id: '?', type: '', text, data: { shape } });
  const wanted = positionFor(ctx, size);
  // En figur uden bane at arve: en ledig plads, i den bane den havner i, eller helt uden for dem.
  const spot = lane
    ? { at: findFreeSpot(figuresOf(ctx), wanted, size), lane }
    : spotInLanes(figuresOf(ctx), flowchartLanes.boxes(ctx.doc), wanted, size);
  const added = addShape(shape, text, spot.at, { role, lane: spot.lane });
  const after = added.command.apply(ctx.doc).doc;
  const linkFrom = from && isShape(from) && roleOf(from) !== 'end' && role !== 'start';
  const link = linkFrom
    ? connectFlow(after, from.id, added.nodeId, labelForNew(after, from.id))
    : null;
  const command = link
    ? composite(added.command.label, [added.command, link.command])
    : added.command;
  return { command, select: added.nodeId, edit: { nodeId: added.nodeId, fresh: true } };
}
