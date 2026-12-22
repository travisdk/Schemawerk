// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  type DiagramAction,
  type DiagramDocument,
  type DiagramNode,
  type EditorContext,
  type EditorEffect,
} from '@schemawerk/core';
import { addElement } from './commands';
import { STORE_NODE } from './constants';
import { measureElement } from './measure';
import { t } from './messages';
import { nodeById, nodesAt, ownNumber, parentOf } from './model';
import { notationOf } from './notation';

const nameOf = (node: DiagramNode) => node.text.trim().toLocaleLowerCase();

/** Datalagrene på et niveau, der står der mere end én gang (samme id eller samme navn). */
export function copiedStores(doc: DiagramDocument, scope: string | null): Set<string> {
  const stores = nodesAt(doc, scope).filter((n) => n.type === STORE_NODE);
  const same = (a: DiagramNode, b: DiagramNode) =>
    ownNumber(a) === ownNumber(b) || (nameOf(a) !== '' && nameOf(a) === nameOf(b));
  return new Set(stores.filter((s) => stores.some((o) => o !== s && same(s, o))).map((s) => s.id));
}

const selectedStore = (ctx: EditorContext) => {
  const node = nodeById(ctx.doc, ctx.selection);
  return node?.type === STORE_NODE ? node : undefined;
};

/** Et nyt datalager med samme id og navn til højre for det markerede; kopien markeres. */
function insertCopy(ctx: EditorContext): EditorEffect | null {
  const store = selectedStore(ctx);
  const at = store && ctx.layout.nodes.get(store.id);
  if (!store || !at) return null;
  const size = measureElement(STORE_NODE, `${store.text} *`, notationOf(ctx.doc));
  const { command, nodeId } = addElement(ctx.doc, {
    type: STORE_NODE,
    parent: parentOf(store),
    text: store.text,
    number: ownNumber(store),
    at: { x: at.x + at.width + 40, y: at.y },
    size,
    occupied: [...ctx.layout.nodes.values()].filter((n) => !n.virtual),
  });
  return { command, select: nodeId };
}

export const copyStoreAction: DiagramAction = {
  id: 'copy-store',
  label: t('action.copyStore'),
  icon: 'copy',
  menu: 'element',
  toolbar: false,
  isEnabled: (ctx) => Boolean(selectedStore(ctx)),
  run: insertCopy,
};
