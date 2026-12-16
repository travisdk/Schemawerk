// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext, EditorEffect } from '@schemawerk/core';
import { addFreeTopic, detachToFree, isFree } from './free';
import { MAP_LAYOUTS, layoutOf, setMapLayout, type MapLayout } from './map-layout';
import { findRootId } from './tree';
import { t } from './messages';

const LAYOUT_LABEL: Readonly<Record<MapLayout, () => string>> = {
  balanced: () => t('action.layoutBalanced'),
  right: () => t('action.layoutRight'),
  org: () => t('action.layoutOrg'),
};

const LAYOUT_ICON: Readonly<Record<MapLayout, string>> = {
  balanced: 'network',
  right: 'align-left',
  org: 'git-fork',
};

function newFree(ctx: EditorContext): EditorEffect | null {
  const { bounds } = ctx.layout;
  const { command, nodeId } = addFreeTopic({ x: bounds.x + bounds.width + 80, y: bounds.y });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

function makeFree(ctx: EditorContext): EditorEffect | null {
  const box = ctx.selection ? ctx.layout.nodes.get(ctx.selection) : undefined;
  if (!ctx.selection || !box) return null;
  const command = detachToFree(ctx.doc, ctx.selection, { x: box.x, y: box.y });
  return command ? { command, select: ctx.selection } : null;
}

const attachedTopic = (ctx: EditorContext): boolean => {
  const node = ctx.doc.nodes.find((n) => n.id === ctx.selection);
  return node !== undefined && node.id !== findRootId(ctx.doc) && !isFree(node);
};

/** «Frit emne» (nyt) og «Gør frit» (tag det valgte emne ud af træet). */
export const freeActions: readonly DiagramAction[] = [
  {
    id: 'add-free',
    menu: 'both',
    placeable: true,
    label: t('action.addFree'),
    icon: 'sticky-note',
    isEnabled: () => true,
    run: newFree,
  },
  {
    id: 'make-free',
    menu: 'element',
    toolbar: false,
    label: t('action.makeFree'),
    icon: 'unlink',
    isEnabled: attachedTopic,
    run: makeFree,
  },
];

/** Valget af layout for hele mind map'et, samlet i én menu. */
export const layoutActions: readonly DiagramAction[] = MAP_LAYOUTS.map((layout) => ({
  id: `layout-${layout}`,
  menu: 'canvas' as const,
  group: 'layout',
  groupLabel: () => t('action.layoutGroup'),
  label: LAYOUT_LABEL[layout](),
  icon: LAYOUT_ICON[layout],
  checked: (ctx: EditorContext) => layoutOf(ctx.doc) === layout,
  isEnabled: () => true,
  run(ctx: EditorContext): EditorEffect | null {
    const command = setMapLayout(ctx.doc, layout);
    return command ? { command } : null;
  },
}));
