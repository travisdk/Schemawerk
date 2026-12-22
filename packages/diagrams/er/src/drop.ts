// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite, type DiagramAction, type EditorContext } from '@schemawerk/core';
import { freeformLineStylesWith } from '@schemawerk/diagram-common';
import { addForeignKeys, connectEntities } from './relations';

/**
 * Slip på tom plads: en ny entitet. Den har ingen kolonner endnu, så fremmednøglen oprettes på
 * «mange»-siden og kobles til relationen (ud fra primærnøglen i den anden ende).
 */
export const erDropChoices = (actions: readonly DiagramAction[]) => ({
  ...freeformLineStylesWith(actions, 'add-entity'),
  connectNew(ctx: EditorContext, sourceId: string, targetId: string, kind: string) {
    const made = connectEntities(ctx.doc, sourceId, targetId, kind);
    if (!made) return null;
    const key = addForeignKeys(made.command.apply(ctx.doc).doc, made.edgeId);
    const command = key ? composite(made.command.label, [made.command, key]) : made.command;
    return { command, select: made.edgeId };
  },
});
