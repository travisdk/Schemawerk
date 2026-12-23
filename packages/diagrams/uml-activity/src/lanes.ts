// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite } from '@schemawerk/core';
import type { EditorContext, EditorEffect } from '@schemawerk/core';
import { placementPoint, findFreeSpot, occupiedRects } from '@schemawerk/diagram-common';
import { addActivityNode } from './commands';
import { LANE_NODE } from './constants';
import { activityLanes, LANE_STYLE } from './layout';
import { t } from './messages';

/** Banerne samles til én tabel efter en ændring (se de fælles banerregler). */
export const tidyLanes = activityLanes.tidy;
export const withTidyLanes = activityLanes.withTidy;

/** Ny bane: lægges til højre for de eksisterende, så de danner én tabel, og navnet redigeres. */
export function newLaneEffect(ctx: EditorContext): EditorEffect {
  const lanes = ctx.doc.nodes.filter((n) => n.type === LANE_NODE);
  const size = { width: LANE_STYLE.emptyWidth, height: LANE_STYLE.emptyHeight };
  // Den første bane lægges på en ledig plads, så den ikke dækker elementer uden bane.
  const at =
    activityLanes.nextPlace(ctx.doc, ctx.layout.nodes) ??
    findFreeSpot(occupiedRects(ctx.layout.nodes), placementPoint(ctx, size), size);
  const added = addActivityNode(ctx.doc, LANE_NODE, {
    at,
    text: t('default.laneNumbered', { number: lanes.length + 1 }),
  });
  const { nodeId } = added;
  const tidy = withTidyLanes(ctx.doc, added.command) ?? added.command;
  const figures = [...ctx.layout.nodes].filter(([, n]) => n.zIndex === undefined);
  const moved = activityLanes.clear(tidy.apply(ctx.doc).doc, nodeId, new Map(figures));
  const command = moved.length > 0 ? composite(tidy.label, [tidy, ...moved]) : tidy;
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}
