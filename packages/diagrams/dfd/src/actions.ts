// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext } from '@schemawerk/core';
import { autoSizeAction } from '@schemawerk/diagram-common';
import { arrangeEffect } from './arrange';
import { EXTERNAL_NODE, PROCESS_NODE, STORE_NODE } from './constants';
import { copyStoreAction } from './copies';
import { deleteEffect, newElementEffect, openLevel, selectedProcess, upLevel } from './effects';
import { t } from './messages';
import { dfdResizable } from './resize';
import { nodeById } from './model';
import { NOTATIONS, notationOf, setNotation } from './notation';

const addAction = (
  id: string,
  type: string,
  label: string,
  icon: string,
  shortcut?: string,
): DiagramAction => ({
  id,
  label,
  icon,
  ...(shortcut ? { shortcut } : {}),
  menu: 'canvas',
  placeable: true,
  isEnabled: () => true,
  run: (ctx) => newElementEffect(ctx, type),
});

const levelActions: readonly DiagramAction[] = [
  {
    id: 'open-level',
    label: t('action.openLevel'),
    icon: 'arrow-down',
    shortcut: 'Ctrl+↓',
    menu: 'element',
    isEnabled: (ctx) => Boolean(selectedProcess(ctx)),
    run: openLevel,
  },
  {
    id: 'up-level',
    label: t('action.upLevel'),
    icon: 'arrow-up',
    shortcut: 'Ctrl+↑',
    menu: 'both',
    isEnabled: (ctx) => Boolean(ctx.scope),
    run: upLevel,
  },
];

const notationActions: readonly DiagramAction[] = NOTATIONS.map((notation) => ({
  id: `notation-${notation}`,
  label: t(`notation.${notation}`),
  group: t('group.notation'),
  checked: (ctx: EditorContext) => notationOf(ctx.doc) === notation,
  isEnabled: () => true,
  run: (ctx: EditorContext) => {
    const command = setNotation(ctx.doc, notation);
    return command ? { command } : null;
  },
}));

export const dfdActions: readonly DiagramAction[] = [
  addAction('add-process', PROCESS_NODE, t('action.newProcess'), 'square-plus', 'Insert'),
  addAction('add-store', STORE_NODE, t('action.newStore'), 'database'),
  addAction('add-external', EXTERNAL_NODE, t('action.newExternal'), 'box'),
  ...levelActions,
  copyStoreAction,
  autoSizeAction((doc, node) => dfdResizable(doc, node)),
  {
    id: 'delete',
    label: t('action.delete'),
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) =>
      Boolean(
        nodeById(ctx.doc, ctx.selection) ?? ctx.doc.edges.find((e) => e.id === ctx.selection),
      ),
    run: deleteEffect,
  },
  {
    id: 'arrange',
    menu: 'canvas',
    label: t('action.arrange'),
    icon: 'layout',
    isEnabled: (ctx) => [...ctx.layout.nodes.values()].filter((n) => !n.virtual).length > 1,
    run: arrangeEffect,
  },
  ...notationActions,
];
