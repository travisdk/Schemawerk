// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Grupper af typens metoder: oprettelse, forbindelser, farver, ikoner og tekst.
import { createDocument, createId, type DiagramType, type EditorContext } from '@schemawerk/core';
import { colorOf } from '@schemawerk/diagram-common';
import { COLOR_CHOICES } from './colors';
import { selectedNode } from './actions';
import { addElement, changeKind, connect, setElementColor, setElementIcon } from './commands';
import { C4_TYPE_ID, ARROW, CONNECTION_KINDS, SYSTEM } from './constants';
import { isBoundary, isElement, iconOf } from './model';
import { defaultTypeAt, levelKindOf } from './rules';
import { t } from './messages';
import { boundaryAtPoint } from './move';

export const connectionMethods = {
  connectionKinds: CONNECTION_KINDS,
  connect(ctx, sourceId, targetId, kind) {
    const result = connect(ctx.doc, sourceId, targetId, kind || ARROW);
    return result ? { command: result.command, select: result.edgeId } : null;
  },
  selectedConnectionKind: (ctx) => ctx.doc.edges.find((e) => e.id === ctx.selection)?.type ?? null,
  setConnectionKind(ctx, kind) {
    const command = ctx.selection ? changeKind(ctx.doc, ctx.selection, kind) : null;
    return command ? { command } : null;
  },
} satisfies Partial<DiagramType>;

/** Det markerede element, hvis det kan få en farve, et ikon eller en tekst (ikke en relation). */
const decorTarget = (ctx: EditorContext) => {
  const node = selectedNode(ctx);
  return node && (isElement(node) || isBoundary(node)) ? node : null;
};

export const decorationMethods = {
  colorChoices: COLOR_CHOICES,
  currentColor: (ctx) => colorOf(selectedNode(ctx)?.data.color),
  canSetColor: (ctx) => Boolean(decorTarget(ctx)),
  setColor(ctx, colorId) {
    const node = decorTarget(ctx);
    const command = node ? setElementColor(ctx.doc, node.id, colorId) : null;
    return command ? { command } : null;
  },
  iconSlot: {
    current: (doc, id) => {
      const node = doc.nodes.find((n) => n.id === id);
      return node ? iconOf(node) : null;
    },
    set(ctx, id, ref) {
      const command = setElementIcon(ctx.doc, id, ref);
      return command ? { command, select: id } : { select: id };
    },
  },
} satisfies Partial<DiagramType>;

/** Et nyt diagram begynder med ét softwaresystem på systemkonteksten. */
export const createEmptyDocument: DiagramType['createEmptyDocument'] = (options = {}) => {
  const doc = createDocument({
    id: options.id ?? createId('doc'),
    diagramType: C4_TYPE_ID,
    title: options.title ?? t('type.untitled'),
    ...(options.now ? { now: options.now } : {}),
  });
  return addElement(doc, SYSTEM, { at: { x: 0, y: 0 }, exact: true }).command.apply(doc).doc;
};

/** Dobbeltklik på et tomt sted: et element af det hyppigste slags på niveauet, med midten i punktet. */
export const createAt: NonNullable<DiagramType['createAt']> = (ctx, point) => {
  const type = defaultTypeAt(levelKindOf(ctx.doc, ctx.scope ?? null));
  const zone = boundaryAtPoint(ctx, point);
  const at = { x: point.x - 100, y: point.y - 48 };
  const { command, nodeId } = addElement(ctx.doc, type, {
    at,
    exact: true,
    scope: ctx.scope ?? null,
    ...(zone ? { zone } : {}),
  });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
};
