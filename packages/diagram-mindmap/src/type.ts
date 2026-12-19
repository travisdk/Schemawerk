// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Over 250 linjer bevidst: mind map-typen samler kommandoer, handlinger og tastatur på ét sted efter skabelonen
// (eksplicitte exports); billedhandlingerne hører til samme objekt.
import {
  setNodeData,
  createDocument,
  createId,
  type DiagramAction,
  type DiagramType,
  type EditorContext,
  type KeyBinding,
} from '@schemawerk/core';
import { insertOutline, moveSubtree, setBranchColor, setTopicText } from './commands';
import { BRANCH_PALETTE, MINDMAP_TYPE_ID, ROOT_NODE, TOPIC_NODE } from './constants';
import { clampImageWidth, nodeImage } from './image';
import { layoutMindMap, mindMapNodeData } from './layout';
import { parseOutline } from './markdown';
import { mindMapDrawings } from './overview';
import { findRootId, isCollapsed } from './tree';
import {
  createChildEffect,
  createSiblingEffect,
  deleteEffect,
  move,
  target,
  toggleFoldEffect,
} from './effects';
import { freeActions, layoutActions } from './actions-free';
import { freeDrop } from './drop';

export { createChildEffect, createSiblingEffect, deleteEffect, toggleFoldEffect } from './effects';
import { validateMindMap } from './validate';
import { t } from './messages';
import { textFormatsOf } from './formats/text-formats';

const keyboard: readonly KeyBinding[] = [
  { key: 'Tab', description: t('key.newChild'), run: createChildEffect },
  { key: 'Enter', description: t('key.newSibling'), run: createSiblingEffect },
  { key: 'Insert', description: t('key.newChild'), run: createChildEffect },
  { key: 'Delete', description: t('key.delete'), run: deleteEffect },
  { key: 'Backspace', description: t('key.delete'), run: deleteEffect },
  { key: ' ', description: t('key.toggleFold'), run: toggleFoldEffect },
  {
    key: 'F2',
    description: t('key.editText'),
    run: (ctx) => {
      const node = target(ctx);
      return node ? { select: node, edit: { nodeId: node } } : null;
    },
  },
  { key: 'ArrowLeft', description: t('key.left'), run: move('left') },
  { key: 'ArrowRight', description: t('key.right'), run: move('right') },
  { key: 'ArrowUp', description: t('key.up'), run: move('up') },
  { key: 'ArrowDown', description: t('key.down'), run: move('down') },
  {
    key: 'Home',
    description: t('key.home'),
    run: (ctx) => ({ select: findRootId(ctx.doc) }),
  },
];

const hasSelection = (ctx: EditorContext) => target(ctx) !== null;
const isTopicSelected = (ctx: EditorContext) =>
  ctx.selection !== null &&
  ctx.selection !== findRootId(ctx.doc) &&
  ctx.doc.nodes.some((n) => n.id === ctx.selection);

const actions: readonly DiagramAction[] = [
  {
    id: 'add-child',
    menu: 'element',
    label: t('action.addChild'),
    icon: 'corner-down-right',
    shortcut: 'Tab',
    isEnabled: hasSelection,
    run: createChildEffect,
  },
  {
    id: 'add-sibling',
    menu: 'element',
    label: t('action.addSibling'),
    icon: 'arrow-down',
    shortcut: 'Enter',
    isEnabled: hasSelection,
    run: createSiblingEffect,
  },
  {
    id: 'toggle-fold',
    menu: 'element',
    label: t('action.fold'),
    labelFor: (ctx) => {
      const node = target(ctx);
      return node && isCollapsed(ctx.doc.nodes.find((n) => n.id === node))
        ? t('action.unfold')
        : t('action.fold');
    },
    icon: 'fold',
    shortcut: t('shortcut.space'),
    isEnabled: (ctx) => {
      const node = target(ctx);
      return node !== null && ctx.doc.edges.some((e) => e.source === node);
    },
    run: toggleFoldEffect,
  },
  {
    id: 'delete',
    label: t('action.delete'),
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: isTopicSelected,
    run: deleteEffect,
  },
  ...freeActions,
  ...layoutActions,
];

/**
 * Laver mind map-diagramtypen. Den rene del (layout, kommandoer, Markdown)
 * kender ikke til React; nodekomponenterne gives med udefra, så samme kode
 * kan bruges i tests uden DOM og i editoren med React-komponenter.
 */
export function createMindMapType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: MINDMAP_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'network',
    createEmptyDocument(options = {}) {
      const rootId = createId('n');
      return createDocument({
        id: options.id ?? createId('doc'),
        diagramType: MINDMAP_TYPE_ID,
        title: options.title ?? t('type.untitled'),
        ...(options.now ? { now: options.now } : {}),
        nodes: [{ id: rootId, type: ROOT_NODE, text: t('type.centralIdea'), data: {} }],
      });
    },
    layout: layoutMindMap,
    validate: validateMindMap,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard,
    actions,
    hints: [t('hint.edit'), t('hint.drag'), t('hint.decor')],
    decor: true,
    multiSelect: true,
    editText: (ctx, nodeId, text) => setTopicText(ctx.doc, nodeId, text),
    canEditText: (doc, nodeId) => doc.nodes.some((n) => n.id === nodeId),
    defaultSelection: findRootId,
    canDrag: (doc, nodeId) => doc.nodes.some((n) => n.id === nodeId && n.type !== ROOT_NODE),
    dropNode(ctx, draggedId, targetId) {
      const command = moveSubtree(ctx.doc, draggedId, targetId);
      return command ? { command, select: draggedId } : null;
    },
    ...freeDrop,
    pasteText(ctx, text) {
      const parent = target(ctx);
      if (!parent) return null;
      const result = insertOutline(ctx.doc, parent, parseOutline(text));
      return result ? { command: result.command, select: result.nodeIds[0] ?? parent } : null;
    },
    // Billedets bredde ændres med hjørnehåndtaget; højden følger billedets forhold.
    resizeNode(ctx, nodeId, bounds) {
      const node = ctx.doc.nodes.find((n) => n.id === nodeId);
      const current = ctx.layout.nodes.get(nodeId);
      const image = nodeImage(ctx.doc, node);
      if (!node || !current || !image) return null;
      const width = clampImageWidth(image.width + (bounds.width - current.width));
      if (width === image.width) return null;
      return { command: setNodeData(nodeId, 'imageWidth', width, t('command.resizeImage')) };
    },
    colorChoices: BRANCH_PALETTE,
    currentColor(ctx) {
      if (!ctx.selection) return null;
      const node = ctx.layout.nodes.get(ctx.selection);
      return node ? mindMapNodeData(node).color : null;
    },
    // Alle emner undtagen roden kan farves (setBranchColor afviser kun roden og ukendte noder).
    canSetColor: (ctx) =>
      ctx.doc.nodes.some((n) => n.id === ctx.selection && n.type === TOPIC_NODE),
    setColor(ctx, colorId) {
      if (!ctx.selection) return null;
      const command = setBranchColor(ctx.doc, ctx.selection, colorId);
      return command ? { command } : null;
    },
    ...textFormatsOf(),
    ...mindMapDrawings,
  };
}
