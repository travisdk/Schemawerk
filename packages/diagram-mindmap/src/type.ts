// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramAction,
  type DiagramType,
  type EditorContext,
  type EditorEffect,
  type KeyBinding,
} from '@schemawerk/core';
import {
  addChild,
  addSibling,
  deleteSubtree,
  insertOutline,
  moveSubtree,
  setBranchColor,
  setTopicText,
  toggleCollapse,
} from './commands';
import { BRANCH_PALETTE, MINDMAP_TYPE_ID, ROOT_NODE } from './constants';
import { layoutMindMap, mindMapNodeData } from './layout';
import { fromMarkdownOutline, parseOutline, toMarkdownOutline } from './markdown';
import { navigate, selectionAfterDelete, type Direction } from './navigation';
import { renderMindMapSvg } from './svg';
import { findRootId } from './tree';
import { validateMindMap } from './validate';

function target(ctx: EditorContext): string | null {
  if (ctx.selection && ctx.doc.nodes.some((n) => n.id === ctx.selection)) return ctx.selection;
  return findRootId(ctx.doc);
}

export function createChildEffect(ctx: EditorContext): EditorEffect | null {
  const parent = target(ctx);
  if (!parent) return null;
  const { command, nodeId } = addChild(ctx.doc, parent);
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function createSiblingEffect(ctx: EditorContext): EditorEffect | null {
  const node = target(ctx);
  if (!node) return null;
  const { command, nodeId } = addSibling(ctx.doc, node);
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function deleteEffect(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteSubtree(ctx.doc, ctx.selection);
  if (!command) return null;
  return { command, select: selectionAfterDelete(ctx, ctx.selection) };
}

export function toggleFoldEffect(ctx: EditorContext): EditorEffect | null {
  const node = target(ctx);
  const command = node ? toggleCollapse(ctx.doc, node) : null;
  return command ? { command } : null;
}

const move =
  (direction: Direction) =>
  (ctx: EditorContext): EditorEffect | null => {
    const next = navigate(ctx, direction);
    return next ? { select: next } : null;
  };

const keyboard: readonly KeyBinding[] = [
  { key: 'Tab', description: 'Nyt underemne', run: createChildEffect },
  { key: 'Enter', description: 'Nyt emne på samme niveau', run: createSiblingEffect },
  { key: 'Insert', description: 'Nyt underemne', run: createChildEffect },
  { key: 'Delete', description: 'Slet emne og underemner', run: deleteEffect },
  { key: 'Backspace', description: 'Slet emne og underemner', run: deleteEffect },
  { key: ' ', description: 'Fold gren ind/ud', run: toggleFoldEffect },
  {
    key: 'F2',
    description: 'Redigér tekst',
    run: (ctx) => {
      const node = target(ctx);
      return node ? { select: node, edit: { nodeId: node } } : null;
    },
  },
  { key: 'ArrowLeft', description: 'Gå til venstre', run: move('left') },
  { key: 'ArrowRight', description: 'Gå til højre', run: move('right') },
  { key: 'ArrowUp', description: 'Gå op', run: move('up') },
  { key: 'ArrowDown', description: 'Gå ned', run: move('down') },
  {
    key: 'Home',
    description: 'Gå til centrum',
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
    label: 'Underemne',
    icon: 'corner-down-right',
    shortcut: 'Tab',
    isEnabled: hasSelection,
    run: createChildEffect,
  },
  {
    id: 'add-sibling',
    menu: 'element',
    label: 'Søskende',
    icon: 'arrow-down',
    shortcut: 'Enter',
    isEnabled: hasSelection,
    run: createSiblingEffect,
  },
  {
    id: 'toggle-fold',
    menu: 'element',
    label: 'Fold',
    icon: 'fold',
    shortcut: 'Mellemrum',
    isEnabled: (ctx) => {
      const node = target(ctx);
      return node !== null && ctx.doc.edges.some((e) => e.source === node);
    },
    run: toggleFoldEffect,
  },
  {
    id: 'delete',
    label: 'Slet',
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: isTopicSelected,
    run: deleteEffect,
  },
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
    displayName: 'Mind map',
    description: 'Emner og undergrene omkring en central idé',
    icon: 'network',
    createEmptyDocument(options = {}) {
      const rootId = createId('n');
      return createDocument({
        id: options.id ?? createId('doc'),
        diagramType: MINDMAP_TYPE_ID,
        title: options.title ?? 'Unavngivet mind map',
        ...(options.now ? { now: options.now } : {}),
        nodes: [{ id: rootId, type: ROOT_NODE, text: 'Central idé', data: {} }],
      });
    },
    layout: layoutMindMap,
    validate: validateMindMap,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard,
    actions,
    hints: ['F2: redigér', 'Træk: flyt gren'],
    editText: (ctx, nodeId, text) => setTopicText(ctx.doc, nodeId, text),
    canEditText: (doc, nodeId) => doc.nodes.some((n) => n.id === nodeId),
    defaultSelection: findRootId,
    canDrag: (doc, nodeId) => doc.nodes.some((n) => n.id === nodeId && n.type !== ROOT_NODE),
    dropNode(ctx, draggedId, targetId) {
      const command = moveSubtree(ctx.doc, draggedId, targetId);
      return command ? { command, select: draggedId } : null;
    },
    pasteText(ctx, text) {
      const parent = target(ctx);
      if (!parent) return null;
      const result = insertOutline(ctx.doc, parent, parseOutline(text));
      return result ? { command: result.command, select: result.nodeIds[0] ?? parent } : null;
    },
    colorChoices: BRANCH_PALETTE,
    currentColor(ctx) {
      if (!ctx.selection) return null;
      const node = ctx.layout.nodes.get(ctx.selection);
      return node ? mindMapNodeData(node).color : null;
    },
    setColor(ctx, colorId) {
      if (!ctx.selection) return null;
      const command = setBranchColor(ctx.doc, ctx.selection, colorId);
      return command ? { command } : null;
    },
    textExports: [
      {
        id: 'markdown',
        label: 'Markdown-outline',
        extension: 'md',
        mimeType: 'text/markdown',
        export: toMarkdownOutline,
      },
    ],
    textImports: [
      {
        id: 'markdown',
        label: 'Markdown-outline',
        extensions: ['md', 'markdown', 'txt'],
        placeholder: '# Emne\n- Første gren\n  - Detalje\n- Anden gren',
        import: (text) => fromMarkdownOutline(text),
      },
    ],
    renderSvg: renderMindMapSvg,
  };
}
