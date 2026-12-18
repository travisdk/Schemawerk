// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  type Command,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
} from '@schemawerk/core';
import { exactPoint, moveNodeTo, nodePosition, placementPoint } from '@schemawerk/uml-common';
import { addActivityNode } from './commands';
import { LANE_NODE } from './constants';
import { LANE_STYLE, laneOf, layoutActivityDiagram } from './layout';
import { t } from './messages';

/**
 * Samler banerne til én tabel: de står i rækkefølge efter, hvor deres midte ligger, og hver bane
 * begynder, hvor den forrige slutter (ingen mellemrum eller overlap). Baner og deres medlemmer
 * flyttes vandret; en bane trukket forbi en anden bytter dermed plads med den.
 */
export function tidyLanes(doc: DiagramDocument): Command | null {
  const layout = layoutActivityDiagram(doc);
  const lanes = doc.nodes
    .filter((n) => n.type === LANE_NODE)
    .flatMap((lane) => {
      const rect = layout.nodes.get(lane.id);
      return rect ? [{ lane, rect }] : [];
    })
    .sort((a, b) => a.rect.x + a.rect.width / 2 - (b.rect.x + b.rect.width / 2));
  const first = lanes[0];
  if (!first) return null;
  const commands: Command[] = [];
  let x = first.rect.x;
  for (const { lane, rect } of lanes) {
    const dx = Math.round(x - rect.x);
    x += rect.width;
    if (dx === 0) continue;
    for (const node of doc.nodes) {
      if (node.id !== lane.id && laneOf(node) !== lane.id) continue;
      const at = nodePosition(node);
      const move = moveNodeTo(doc, node.id, exactPoint({ x: at.x + dx, y: at.y }));
      if (move) commands.push(move);
    }
  }
  return commands.length > 0 ? composite(t('command.arrangeLanes'), commands) : null;
}

/** Kører en kommando og samler derefter banerne, så ændringen og oprydningen er ét undo-trin. */
export function withTidyLanes(doc: DiagramDocument, command: Command | null): Command | null {
  if (!command) return null;
  const tidy = tidyLanes(command.apply(doc).doc);
  return tidy ? composite(command.label, [command, tidy]) : command;
}

/** Ny bane: lægges til højre for de eksisterende, så de danner én tabel, og navnet redigeres. */
export function newLaneEffect(ctx: EditorContext): EditorEffect {
  const lanes = ctx.doc.nodes.filter((n) => n.type === LANE_NODE);
  const rects = lanes.map((l) => ctx.layout.nodes.get(l.id)).filter((r) => r !== undefined);
  const right = rects.length > 0 ? Math.max(...rects.map((r) => r.x + r.width)) : null;
  const top = rects.length > 0 ? Math.min(...rects.map((r) => r.y)) : null;
  const at =
    right !== null && top !== null
      ? { x: right, y: top }
      : placementPoint(ctx, { width: LANE_STYLE.emptyWidth, height: LANE_STYLE.emptyHeight });
  const added = addActivityNode(ctx.doc, LANE_NODE, {
    at,
    text: t('default.laneNumbered', { number: lanes.length + 1 }),
  });
  const { nodeId } = added;
  const command = withTidyLanes(ctx.doc, added.command) ?? added.command;
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}
