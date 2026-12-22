// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Grupper af typens metoder: oprettelse, forbindelser, farver og ikoner.
import { createDocument, createId, type DiagramType, type EditorContext } from '@schemawerk/core';
import { selectedNode } from './actions';
import { COLOR_CHOICES, colorOf } from './colors';
import {
  addElement,
  changeKind,
  connect,
  setElementColor,
  setElementIcon,
  zoneAt,
} from './commands';
import {
  ARCHITECTURE_TYPE_ID,
  ARROW,
  COMPONENT_NODE,
  CONNECTION_KINDS,
  JUNCTION_NODE,
} from './constants';
import { measureComponent } from './measure';
import { t } from './messages';
import { iconOf } from './model';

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

/** Det markerede element, hvis det kan få en farve (knudepunkter kan ikke). */
function colorTarget(ctx: EditorContext) {
  const node = selectedNode(ctx);
  return node && node.type !== JUNCTION_NODE ? node : null;
}

export const decorationMethods = {
  colorChoices: COLOR_CHOICES,
  currentColor: (ctx) => colorOf(selectedNode(ctx)?.data.color),
  canSetColor: (ctx) => Boolean(colorTarget(ctx)),
  setColor(ctx, colorId) {
    const node = colorTarget(ctx);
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

/** Et nyt diagram begynder med én komponent. */
export const createEmptyDocument: DiagramType['createEmptyDocument'] = (options = {}) => {
  const doc = createDocument({
    id: options.id ?? createId('doc'),
    diagramType: ARCHITECTURE_TYPE_ID,
    title: options.title ?? t('type.untitled'),
    ...(options.now ? { now: options.now } : {}),
  });
  return addElement(doc, COMPONENT_NODE, { at: { x: 0, y: 0 }, exact: true }).command.apply(doc)
    .doc;
};

/** Dobbeltklik på lærredet: en komponent med midten i punktet (i zonen under musen). */
export const createAt: NonNullable<DiagramType['createAt']> = (ctx, point) => {
  const zone = zoneAt(ctx.doc, point);
  const probe = { id: '?', type: COMPONENT_NODE, text: t('default.component'), data: {} };
  const size = measureComponent(probe);
  const at = { x: point.x - size.width / 2, y: point.y - size.height / 2 };
  const { command, nodeId } = addElement(ctx.doc, COMPONENT_NODE, { at, exact: true, zone });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
};
