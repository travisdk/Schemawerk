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
import { BRANCH_PALETTE, MINDMAP_TYPE_ID, ROOT_NODE, TOPIC_NODE } from './constants';
import { clampImageWidth, nodeImage } from './image';
import { layoutMindMap, mindMapNodeData } from './layout';
import { fromMarkdownOutline, parseOutline, toMarkdownOutline } from './markdown';
import { navigate, selectionAfterDelete, type Direction } from './navigation';
import { renderMindMapSvg } from './svg';
import { findRootId } from './tree';
import { validateMindMap } from './validate';
import { t } from './messages';
import { firstContentLine } from './formats/detect';
import { freeMindReferences, fromFreeMind, toFreeMind, toFreeMindBundle } from './formats/freemind';
import { imagesLeftOutWarning } from './formats/spec';
import { fromOpml, toOpml } from './formats/opml';
import { fromMermaidMindmap, toMermaidMindmap } from './formats/mermaid-mindmap';
import { fromPlantUmlMindmap, toPlantUmlMindmap } from './formats/plantuml-mindmap';
import { fromXmind, xmindSheets } from './formats/xmind';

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
    hints: [t('hint.edit'), t('hint.drag')],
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
    textExports: [
      {
        id: 'markdown',
        label: t('format.markdownOutline'),
        extension: 'md',
        mimeType: 'text/markdown',
        export: toMarkdownOutline,
        exportWarnings: (doc) => imagesLeftOutWarning(doc, t('format.markdownOutline')),
      },
      {
        id: 'freemind',
        label: t('format.freemind'),
        extension: 'mm',
        mimeType: 'application/x-freemind',
        export: toFreeMind,
        exportFiles: toFreeMindBundle,
      },
      {
        id: 'opml',
        label: t('format.opml'),
        extension: 'opml',
        mimeType: 'text/x-opml',
        export: toOpml,
        exportWarnings: (doc) => imagesLeftOutWarning(doc, t('format.opml')),
      },
      {
        id: 'mermaid-mindmap',
        label: t('format.mermaidMindmap'),
        extension: 'mmd',
        mimeType: 'text/plain',
        export: toMermaidMindmap,
        exportWarnings: (doc) => imagesLeftOutWarning(doc, t('format.mermaidMindmap')),
      },
      {
        id: 'plantuml-mindmap',
        label: t('format.plantumlMindmap'),
        extension: 'puml',
        mimeType: 'text/plain',
        export: toPlantUmlMindmap,
        exportWarnings: (doc) => imagesLeftOutWarning(doc, t('format.plantumlMindmap')),
      },
    ],
    textImports: [
      {
        id: 'markdown',
        label: t('format.markdownOutline'),
        extensions: ['md', 'markdown', 'txt'],
        placeholder: t('import.placeholder'),
        import: (text) => fromMarkdownOutline(text),
      },
      {
        id: 'freemind',
        label: t('format.freemind'),
        extensions: ['mm'],
        placeholder: t('import.freemindPlaceholder'),
        detect: (text) => /<map[\s>]/.test(text) && /<node[\s>]/.test(text),
        references: freeMindReferences,
        import: fromFreeMind,
      },
      {
        id: 'opml',
        label: t('format.opml'),
        extensions: ['opml', 'xml'],
        placeholder: t('import.opmlPlaceholder'),
        detect: (text) => /<opml[\s>]/.test(text),
        import: fromOpml,
      },
      {
        id: 'mermaid-mindmap',
        label: t('format.mermaidMindmap'),
        extensions: ['mmd', 'mermaid'],
        placeholder: t('import.mermaidMindmapPlaceholder'),
        detect: (text) => firstContentLine(text) === 'mindmap',
        import: fromMermaidMindmap,
      },
      {
        id: 'plantuml-mindmap',
        label: t('format.plantumlMindmap'),
        extensions: ['puml', 'plantuml'],
        placeholder: t('import.plantumlMindmapPlaceholder'),
        detect: (text) => firstContentLine(text) === '@startmindmap',
        import: fromPlantUmlMindmap,
      },
      {
        id: 'xmind',
        label: t('format.xmind'),
        extensions: ['xmind'],
        binary: true,
        sheets: xmindSheets,
        import: () => {
          throw new Error(t('error.binaryFormat'));
        },
        importBytes: (bytes, options) => fromXmind(bytes, options),
      },
    ],
    renderSvg: renderMindMapSvg,
  };
}
