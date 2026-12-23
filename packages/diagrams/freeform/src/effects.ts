// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, EditorContext, EditorEffect, Point } from '@schemawerk/core';
import { findFreeSpot, placementPoint } from '@schemawerk/diagram-common';
import type { ShapeId } from '@schemawerk/shapes';
import { addIcon, addLine, addShape, moveElements, removeElements, setIcon } from './commands';
import { ICON_DEFAULT } from './constants';
import { groupMembers } from './groups';
import { t } from './messages';
import { measureShape } from './measure';
import { isIcon, isShape, nodeById, nodePositionOf } from './model';

/** De markerede elementer (ét eller flere). */
export const selectedOf = (ctx: EditorContext): readonly string[] =>
  ctx.selected && ctx.selected.length > 0 ? ctx.selected : ctx.selection ? [ctx.selection] : [];

const occupied = (ctx: EditorContext) =>
  [...ctx.layout.nodes.values()].filter((n) => n.data.kind !== 'point');

/** Hvor et nyt element skal stå: det ønskede punkt (midten), ellers midt i det synlige, og ikke oven i andre. */
function spot(ctx: EditorContext, size: { width: number; height: number }, centre?: Point): Point {
  const wanted = centre
    ? { x: centre.x - size.width / 2, y: centre.y - size.height / 2 }
    : placementPoint(ctx, size);
  return findFreeSpot(occupied(ctx), wanted, size);
}

const defaultText = (shape: ShapeId): string =>
  shape === 'text' ? t('default.text') : shape === 'line' ? '' : t('default.shape');

/** En ny figur (eller tekstboks) som begynder at blive skrevet i. */
export function addShapeEffect(ctx: EditorContext, shape: ShapeId, centre?: Point): EditorEffect {
  const text = defaultText(shape);
  const size = measureShape({ id: '?', type: '', text, data: { shape } });
  const added = addShape(shape, text, spot(ctx, size, centre));
  return {
    command: added.command,
    select: added.nodeId,
    edit: { nodeId: added.nodeId, fresh: true },
  };
}

/** Et nyt ikon som selvstændigt element; ikonvælgeren åbnes, så brugeren vælger det. */
export function addIconEffect(ctx: EditorContext, centre?: Point): EditorEffect {
  const size = { width: ICON_DEFAULT, height: ICON_DEFAULT };
  const added = addIcon('lucide:shapes', spot(ctx, size, centre));
  return { command: added.command, select: added.nodeId, pickIcon: added.nodeId };
}

export function pickIconEffect(ctx: EditorContext): EditorEffect | null {
  const node = ctx.selection ? nodeById(ctx.doc, ctx.selection) : undefined;
  return node && (isShape(node) || isIcon(node)) ? { pickIcon: node.id } : null;
}

export function removeEffect(ctx: EditorContext): EditorEffect | null {
  const command = removeElements(ctx.doc, selectedOf(ctx));
  return command ? { command, select: null } : null;
}

/** En gruppe flyttes som én: medlemmerne følger det trukne element. */
export function withGroups(
  doc: DiagramDocument,
  layout: EditorContext['layout'],
  moves: ReadonlyMap<string, Point>,
): Map<string, Point> {
  const out = new Map(moves);
  for (const [id, to] of moves) {
    const from = layout.nodes.get(id) ?? nodePositionOf(doc, id);
    if (!from) continue;
    for (const member of groupMembers(doc, id)) {
      if (out.has(member)) continue;
      const m = layout.nodes.get(member);
      if (m) out.set(member, { x: m.x + (to.x - from.x), y: m.y + (to.y - from.y) });
    }
  }
  return out;
}

export function moveManyEffect(
  ctx: EditorContext,
  moves: ReadonlyMap<string, Point>,
): EditorEffect | null {
  const command = moveElements(ctx.doc, withGroups(ctx.doc, ctx.layout, moves));
  return command ? { command } : null;
}

export function moveEffect(ctx: EditorContext, id: string, to: Point): EditorEffect | null {
  const effect = moveManyEffect(ctx, new Map([[id, to]]));
  return effect ? { ...effect, select: id } : { select: id };
}

export const setIconEffect = (
  ctx: EditorContext,
  id: string,
  ref: string | null,
): EditorEffect | null => {
  const command = setIcon(ctx.doc, id, ref);
  return command ? { command, select: id } : { select: id };
};

/** En fri linje med to frie ender midt i udsnittet (eller ved punktet); enderne kan trækkes til figurer. */
export function addLineEffect(ctx: EditorContext, centre?: Point): EditorEffect | null {
  // Uden punkt: en ledig plads til linjen midt i udsnittet.
  const box = { width: 160, height: 16 };
  const free = () => findFreeSpot(occupied(ctx), placementPoint(ctx, box), box);
  const middle =
    centre ?? (({ x, y }) => ({ x: x + box.width / 2, y: y + box.height / 2 }))(free());
  const result = addLine(
    ctx.doc,
    { at: { x: middle.x - 80, y: middle.y } },
    { at: { x: middle.x + 80, y: middle.y } },
    {},
  );
  return result ? { command: result.command, select: result.edgeId } : null;
}
