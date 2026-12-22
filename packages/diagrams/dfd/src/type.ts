// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramType,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import {
  bulkDelete,
  edgeEnds,
  freeformBulk,
  moveNodeTo,
  parseEdgeLabel,
  resizeMethods,
} from '@schemawerk/diagram-common';
import { dfdActions } from './actions';
import { dfdClipboard } from './clipboard';
import { addElement, deleteDfdElement, renameElement, renameFlow } from './commands';
import { DFD_CONNECTION_KINDS, DFD_TYPE_ID, PROCESS_NODE } from './constants';
import { dfdLineStyles } from './drop';
import { connectEffect } from './effects';
import { dfdKeyboard } from './keyboard';
import { layoutDfd } from './layout';
import { dfdLevels } from './levels';
import { measureElement } from './measure';
import { t } from './messages';
import { dfdTextExports } from './mermaid';
import { nodeById } from './model';
import { notationOf } from './notation';
import { dfdResizable } from './resize';
import { dfdDrawings } from './overview';
import { validateDfd } from './validate';

/** Et tomt dataflowdiagram: kontekstdiagrammets ene proces midt på lærredet. */
function createEmptyDfd(options: { id?: string; title?: string; now?: string } = {}) {
  const empty = createDocument({
    id: options.id ?? createId('doc'),
    diagramType: DFD_TYPE_ID,
    title: options.title ?? t('type.untitled'),
    ...(options.now ? { now: options.now } : {}),
  });
  const name = t('default.system');
  const size = measureElement(PROCESS_NODE, name, 'yourdon');
  const at = { x: -size.width / 2, y: -size.height / 2 };
  return addElement(empty, { type: PROCESS_NODE, parent: null, text: name, at }).command.apply(
    empty,
  ).doc;
}

/** Dobbeltklik på lærredet: en ny proces centreret om punktet, klar til navngivning. */
function processAt(ctx: EditorContext, point: Point): EditorEffect {
  const size = measureElement(PROCESS_NODE, '', notationOf(ctx.doc));
  const at = { x: point.x - size.width / 2, y: point.y - size.height / 2 };
  const { command, nodeId } = addElement(ctx.doc, {
    type: PROCESS_NODE,
    parent: ctx.scope ?? null,
    at,
  });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

/** Laver dataflowdiagram-typen med de givne (platformsspecifikke) komponenter. */
export function createDfdType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: DFD_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'workflow',
    createEmptyDocument: createEmptyDfd,
    layout: layoutDfd,
    validate: validateDfd,
    levels: dfdLevels,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: dfdKeyboard,
    actions: dfdActions,
    hints: [t('hint.doubleClick'), t('hint.dragDot'), t('hint.arrows')],
    editOnType: false,
    editText(ctx, id, text) {
      if (nodeById(ctx.doc, id)) return renameElement(ctx.doc, id, text);
      return renameFlow(ctx.doc, id, parseEdgeLabel(text).label);
    },
    canEditText: (doc, id) => Boolean(nodeById(doc, id)) || doc.edges.some((e) => e.id === id),
    defaultSelection: (doc) => doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => Boolean(nodeById(doc, id)),
    ...dfdClipboard,
    ...dfdLineStyles,
    ...resizeMethods(dfdResizable),
    edgeEnds: edgeEnds(),
    moveNode(ctx, id, position) {
      const command = moveNodeTo(ctx.doc, id, position);
      return command ? { command, select: id } : { select: id };
    },
    moveElements: freeformBulk.moveElements,
    deleteElements: bulkDelete((doc, _layout, id) => deleteDfdElement(doc, id)),
    connectionKinds: DFD_CONNECTION_KINDS,
    connect: (ctx, sourceId, targetId) => connectEffect(ctx, sourceId, targetId),
    createAt: processAt,
    textExports: dfdTextExports,
    ...dfdDrawings,
  };
}
