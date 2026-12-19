// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorEffect } from '@schemawerk/core';
import type { EditingState } from './store-types';

/** Redigeringstilstanden for en effekt der åbner en node (tekst, markør og om noden er ny). */
export function editingOf(edit: NonNullable<EditorEffect['edit']>): EditingState {
  return {
    nodeId: edit.nodeId,
    fresh: edit.fresh ?? false,
    ...(edit.initialText !== undefined ? { initialText: edit.initialText } : {}),
    ...(edit.focus !== undefined ? { focus: edit.focus } : {}),
  };
}

/** Hvad en effekt åbner bagefter: tekstredigering eller ikonvælgeren. */
export function followUpOf(effect: EditorEffect) {
  return {
    editing: effect.edit ? editingOf(effect.edit) : null,
    iconTarget: effect.pickIcon ?? null,
  };
}
