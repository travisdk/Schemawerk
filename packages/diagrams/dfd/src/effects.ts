// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect } from '@schemawerk/core';
import { placementPoint } from '@schemawerk/diagram-common';
import { addElement, connectFlow, deleteDfdElement } from './commands';
import { PROCESS_NODE } from './constants';
import { measureElement } from './measure';
import { nodeById } from './model';
import { notationOf } from './notation';

/** Et nyt element til højre for det markerede, ellers midt i visningen, på det åbne niveau. */
export function newElementEffect(ctx: EditorContext, type: string): EditorEffect {
  const size = measureElement(type, '', notationOf(ctx.doc));
  const selected = nodeById(ctx.doc, ctx.selection)
    ? ctx.layout.nodes.get(ctx.selection ?? '')
    : undefined;
  const at = selected
    ? { x: selected.x + selected.width + 72, y: selected.y }
    : placementPoint(ctx, size);
  const { command, nodeId } = addElement(ctx.doc, {
    type,
    parent: ctx.scope ?? null,
    at,
    size,
    occupied: [...ctx.layout.nodes.values()].filter((n) => !n.virtual),
  });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function deleteEffect(ctx: EditorContext): EditorEffect | null {
  const command = ctx.selection ? deleteDfdElement(ctx.doc, ctx.selection) : null;
  return command ? { command, select: null } : null;
}

export function connectEffect(
  ctx: EditorContext,
  sourceId: string,
  targetId: string,
): EditorEffect | null {
  const made = connectFlow(ctx.doc, sourceId, targetId, ctx.scope ?? null);
  return made ? { command: made.command, select: made.edgeId } : null;
}

/** Den markerede proces, hvis en proces er markeret. */
export function selectedProcess(ctx: EditorContext) {
  const node = nodeById(ctx.doc, ctx.selection);
  return node?.type === PROCESS_NODE ? node : undefined;
}

export function openLevel(ctx: EditorContext): EditorEffect | null {
  const process = selectedProcess(ctx);
  return process ? { scope: process.id, select: null } : null;
}

/** Et niveau op; den proces man kom fra, er markeret. */
export function upLevel(ctx: EditorContext): EditorEffect | null {
  const process = nodeById(ctx.doc, ctx.scope);
  if (!process) return null;
  const parent = typeof process.data.parent === 'string' ? process.data.parent : null;
  return { scope: parent, select: process.id };
}
