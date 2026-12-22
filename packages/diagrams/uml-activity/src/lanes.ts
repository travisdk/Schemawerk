// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect } from '@schemawerk/core';
import { placementPoint } from '@schemawerk/diagram-common';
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
  const at =
    activityLanes.nextPlace(ctx.doc, ctx.layout.nodes) ??
    placementPoint(ctx, { width: LANE_STYLE.emptyWidth, height: LANE_STYLE.emptyHeight });
  const added = addActivityNode(ctx.doc, LANE_NODE, {
    at,
    text: t('default.laneNumbered', { number: lanes.length + 1 }),
  });
  const { nodeId } = added;
  const command = withTidyLanes(ctx.doc, added.command) ?? added.command;
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}
