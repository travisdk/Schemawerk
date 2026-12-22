// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect, KeyBinding } from '@schemawerk/core';
import { freeformKeyboard, placementPoint } from '@schemawerk/diagram-common';
import { addEntity, deleteErElement } from './commands';
import { t } from './messages';
import { erNudge } from './row-snap';

/** Hvor en ny entitet lægges: til højre for den markerede, ellers midt i visningen. */
function newEntityPoint(ctx: EditorContext): { x: number; y: number } {
  const selected = ctx.selection ? ctx.layout.nodes.get(ctx.selection) : undefined;
  if (selected) return { x: selected.x + selected.width + 64, y: selected.y };
  return placementPoint(ctx, { width: 180, height: 90 });
}

export function newEntityEffect(ctx: EditorContext): EditorEffect {
  const { command, nodeId } = addEntity(ctx.doc, { at: newEntityPoint(ctx) });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function deleteEffect(ctx: EditorContext): EditorEffect | null {
  const command = ctx.selection ? deleteErElement(ctx.doc, ctx.selection) : null;
  return command ? { command, select: null } : null;
}

/** De fælles taster for frit placerede diagrammer, plus Insert for en ny entitet. */
export const erKeyboard: readonly KeyBinding[] = [
  ...freeformKeyboard({ remove: deleteEffect, move: erNudge }),
  { key: 'Insert', description: t('key.newEntity'), run: newEntityEffect },
];
