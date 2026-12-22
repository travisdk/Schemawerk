// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext } from '@schemawerk/core';
import { freeformLineStyles } from '@schemawerk/diagram-common';
import { dfdActions } from './actions';
import { EXTERNAL_NODE, PROCESS_NODE, STORE_NODE, portEdge } from './constants';
import { nodeById } from './model';
import { flowAllowed } from './validate';

const CHOICES: readonly (readonly [string, string])[] = [
  ['add-process', PROCESS_NODE],
  ['add-store', STORE_NODE],
  ['add-external', EXTERNAL_NODE],
];

/** Kun de typer en strøm fra elementet må gå til; fra en port på kanten kun en proces. */
function dropChoices(ctx: EditorContext, sourceId: string): readonly DiagramAction[] {
  const source = portEdge(sourceId) ? undefined : nodeById(ctx.doc, sourceId)?.type;
  return CHOICES.filter(
    ([, type]) => flowAllowed(source, type) || (portEdge(sourceId) && type === PROCESS_NODE),
  ).flatMap(([id]) => dfdActions.filter((a) => a.id === id));
}

export const dfdLineStyles = { ...freeformLineStyles, dropChoices };
