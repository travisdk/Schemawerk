// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite, type DiagramAction, type EditorEffect, type Point } from '@schemawerk/core';
import type { MenuItem } from './Menu';
import { placedEffect } from './placed-effect';
import type { EditorActions, EditorState } from './store';

type State = EditorState & EditorActions;

/** En ny node ved `point`, forbundet fra `sourceId` med den valgte relationstype, som ét undo-trin. */
export function connectedNew(
  state: State,
  action: DiagramAction,
  sourceId: string,
  point: Point,
): EditorEffect | null {
  const kind = state.connectionKind ?? state.type.connectionKinds?.[0]?.id;
  if (!state.type.connect || !kind) return null;
  const ctx = { ...state.context(), selection: null };
  const placed = placedEffect(state, action, ctx, point);
  if (!placed?.command || !placed.select) return null;
  const doc = placed.command.apply(ctx.doc).doc;
  const layout = state.type.layout(doc, { measureText: state.measure, scope: state.scope });
  const next = { ...ctx, doc, layout };
  const link = state.type.connectNew
    ? state.type.connectNew(next, sourceId, placed.select, kind)
    : state.type.connect(next, sourceId, placed.select, kind);
  if (!link?.command) return null;
  return { ...placed, command: composite(placed.command.label, [placed.command, link.command]) };
}

/** Menuen ved slippunktet: de nodetyper der kan oprettes og forbindes herfra. */
export function dropMenuItems(state: State, sourceId: string, point: Point): MenuItem[] {
  const choices = state.type.dropChoices?.(state.context(), sourceId) ?? [];
  return choices
    .filter((action) => connectedNew(state, action, sourceId, point) !== null)
    .map((action) => ({
      id: `drop:${action.id}`,
      label: action.label,
      ...(action.icon ? { icon: action.icon } : {}),
      onSelect: () => state.dispatch(connectedNew(state, action, sourceId, point)),
    }));
}
