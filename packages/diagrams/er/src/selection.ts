// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext } from '@schemawerk/core';
import { ENTITY_NODE, isRelationship } from './constants';

/** Den markerede entitet, hvis en entitet er markeret. */
export const selectedEntity = (ctx: EditorContext) =>
  ctx.selection
    ? ctx.doc.nodes.find((n) => n.id === ctx.selection && n.type === ENTITY_NODE)
    : undefined;

/** Den markerede relation, hvis en relation er markeret. */
export const selectedRelation = (ctx: EditorContext) =>
  ctx.selection
    ? ctx.doc.edges.find((e) => e.id === ctx.selection && isRelationship(e.type))
    : undefined;
