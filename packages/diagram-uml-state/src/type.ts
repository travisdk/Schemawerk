// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createDocument,
  createId,
  type DiagramAction,
  type DiagramType,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import {
  bulkDelete,
  bulkMove,
  freeformKeyboard,
  moveNodes,
  pasteElements,
  placementPoint,
  selectedNode,
  freeformLineStylesWith,
  type MoveHandler,
} from '@schemawerk/uml-common';
import { addStateNode, connectStates, setStateText, setTransitionLabel } from './commands';
import {
  CHOICE_NODE,
  FINAL_NODE,
  INITIAL_NODE,
  STATE_CONNECTION_KINDS,
  STATE_NODE,
  TRANSITION,
  UML_STATE_TYPE_ID,
} from './constants';
import { descendantsOf, hasChildren, stateTree } from './hierarchy';
import { layoutStateDiagram, measureStateNode } from './layout';
import { activityActions } from './activity-actions';
import {
  arrangeStates,
  containerAt,
  copyStates,
  deleteStateElement,
  firstChildSpot,
  landingContainer,
  moveStateElement,
} from './structure';
import { fromMermaidState, toMermaidState } from './mermaid';
import { fromPlantUmlState, toPlantUmlState } from './plantuml';
import { stateDrawings } from './overview';
import { validateStateDiagram } from './validate';
import { t } from './messages';

function belowSelection(ctx: EditorContext, type: string): Point {
  const size = measureStateNode({ id: '?', type, text: t('default.state'), data: {} });
  const rect = ctx.selection ? ctx.layout.nodes.get(ctx.selection) : undefined;
  if (rect) return { x: rect.x + rect.width / 2 - size.width / 2, y: rect.y + rect.height + 72 };
  return placementPoint(ctx, size);
}

/** Et nyt element ved siden af det valgte havner i samme sammensatte tilstand. */
function parentForNew(ctx: EditorContext): string | null {
  const node = selectedNode(ctx);
  return node ? (stateTree(ctx.doc).parent.get(node.id) ?? null) : null;
}

/**
 * Opretter et element under det valgte og forbinder dem med en transition,
 * så forløbet kan bygges med tastaturet (Insert, skriv navn, Ctrl+Enter, Insert …).
 */
function addEffect(type: string) {
  return (ctx: EditorContext): EditorEffect | null => {
    const added = addStateNode(ctx.doc, type, {
      at: belowSelection(ctx, type),
      parent: parentForNew(ctx),
    });
    const from = selectedNode(ctx);
    const link = from && connectStates(added.command.apply(ctx.doc).doc, from.id, added.nodeId);
    const command = link
      ? composite(added.command.label, [added.command, link.command])
      : added.command;
    return type === STATE_NODE
      ? { command, select: added.nodeId, edit: { nodeId: added.nodeId, fresh: true } }
      : { command, select: added.nodeId };
  };
}

/**
 * Ny undertilstand i den valgte tilstand: lige under hovedet, eller under det
 * nederste af det eksisterende indhold. Tilstanden bliver dermed sammensat.
 */
function addSubstate(ctx: EditorContext): EditorEffect | null {
  const parent = selectedNode(ctx);
  if (parent?.type !== STATE_NODE) return null;
  const tree = stateTree(ctx.doc);
  const kids = (tree.children.get(parent.id) ?? [])
    .map((c) => ctx.layout.nodes.get(c.id))
    .filter((r) => r !== undefined);
  const at =
    kids.length === 0
      ? firstChildSpot(ctx.layout, parent.id)
      : {
          x: Math.min(...kids.map((r) => r.x)),
          y: Math.max(...kids.map((r) => r.y + r.height)) + 48,
        };
  if (!at) return null;
  const { command, nodeId } = addStateNode(ctx.doc, STATE_NODE, {
    at,
    exact: true,
    parent: parent.id,
  });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

const moveState: MoveHandler = (ctx, id, to) => {
  const command = moveStateElement(ctx.doc, ctx.layout, id, to);
  return command ? { command, select: id } : { select: id };
};

/** Flyt og slet mange: sammensatte tilstande først (de flytter deres indhold med), resten mod ét layout. */
const bulkEdits = {
  moveElements: bulkMove(moveStateElement, {
    layout: (doc) => layoutStateDiagram(doc),
    contents: (doc, id) => {
      const tree = stateTree(doc);
      return hasChildren(tree, id) ? descendantsOf(tree, id) : null;
    },
  }),
  deleteElements: bulkDelete(deleteStateElement),
};

function deleteEffect(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteStateElement(ctx.doc, ctx.layout, ctx.selection);
  return command ? { command, select: null } : null;
}

const newState = addEffect(STATE_NODE);

function arrangeEffect(ctx: EditorContext): EditorEffect | null {
  // Elementer uden indhold måles fra layoutet (med de rigtige skrifter).
  const measured = (id: string) => {
    const r = ctx.layout.nodes.get(id);
    const composite = (r?.data as { header?: number } | undefined)?.header !== undefined;
    return r && !composite ? { width: r.width, height: r.height } : null;
  };
  const positions = arrangeStates(ctx.doc, undefined, measured);
  const command = moveNodes(ctx.doc, positions);
  return command ? { command } : null;
}

const actions: readonly DiagramAction[] = [
  {
    id: 'add-state',
    menu: 'both',
    placeable: true,
    label: t('action.newState'),
    icon: 'square-plus',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newState,
  },
  {
    id: 'add-substate',
    menu: 'element',
    label: t('action.newSubstate'),
    icon: 'square-plus',
    isEnabled: (ctx) => selectedNode(ctx)?.type === STATE_NODE,
    run: addSubstate,
  },
  {
    id: 'add-initial',
    menu: 'canvas',
    placeable: true,
    label: t('action.initial'),
    icon: 'circle',
    isEnabled: () => true,
    run: addEffect(INITIAL_NODE),
  },
  {
    id: 'add-final',
    menu: 'both',
    placeable: true,
    label: t('action.final'),
    icon: 'circle-dot',
    isEnabled: () => true,
    run: addEffect(FINAL_NODE),
  },
  {
    id: 'add-choice',
    menu: 'both',
    placeable: true,
    label: t('action.choice'),
    icon: 'diamond',
    isEnabled: () => true,
    run: addEffect(CHOICE_NODE),
  },
  ...activityActions,
  {
    id: 'delete',
    label: t('action.delete'),
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) =>
      Boolean(
        ctx.selection && (selectedNode(ctx) ?? ctx.doc.edges.some((e) => e.id === ctx.selection)),
      ),
    run: deleteEffect,
  },
  {
    id: 'arrange',
    menu: 'canvas',
    label: t('action.arrange'),
    icon: 'layout',
    isEnabled: (ctx) => ctx.doc.nodes.length > 1,
    run: arrangeEffect,
  },
];

export function createUmlStateType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: UML_STATE_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'circle-dot',
    createEmptyDocument(options = {}) {
      let doc = createDocument({
        id: options.id ?? createId('doc'),
        diagramType: UML_STATE_TYPE_ID,
        title: options.title ?? t('type.untitled'),
        ...(options.now ? { now: options.now } : {}),
      });
      const start = addStateNode(doc, INITIAL_NODE, { at: { x: 49, y: 0 }, exact: true });
      doc = start.command.apply(doc).doc;
      const state = addStateNode(doc, STATE_NODE, { at: { x: 0, y: 96 }, exact: true });
      doc = state.command.apply(doc).doc;
      const link = connectStates(doc, start.nodeId, state.nodeId);
      return link ? link.command.apply(doc).doc : doc;
    },
    layout: layoutStateDiagram,
    validate: validateStateDiagram,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: [
      ...freeformKeyboard({ remove: deleteEffect, move: moveState }),
      { key: 'Insert', description: t('key.newState'), run: newState },
    ],
    actions,
    hints: [t('hint.dragDot'), t('hint.dragIntoState'), t('hint.edit')],
    editOnType: false,
    editText(ctx, id, text) {
      if (ctx.doc.nodes.some((n) => n.id === id)) return setStateText(ctx.doc, id, text);
      return setTransitionLabel(ctx.doc, id, text);
    },
    canEditText(doc, id) {
      const node = doc.nodes.find((n) => n.id === id);
      if (node) return node.type === STATE_NODE;
      return doc.edges.some((e) => e.id === id && e.type === TRANSITION);
    },
    defaultSelection: (doc) =>
      doc.nodes.find((n) => n.type === STATE_NODE)?.id ?? doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    copy: copyStates,
    paste: pasteElements,
    ...freeformLineStylesWith(actions, 'add-state', 'add-choice', 'add-final'),
    moveNode: moveState,
    ...bulkEdits,
    movesAlong: (doc, id) => descendantsOf(stateTree(doc), id),
    dropContainer: (ctx, id, position) => landingContainer(ctx.doc, ctx.layout, id, position),
    connectionKinds: STATE_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId) {
      const result = connectStates(ctx.doc, sourceId, targetId);
      return result ? { command: result.command, select: result.edgeId } : null;
    },
    createAt(ctx, point) {
      const size = measureStateNode({
        id: '?',
        type: STATE_NODE,
        text: t('default.state'),
        data: {},
      });
      const parent = containerAt(ctx.doc, ctx.layout, point);
      const { command, nodeId } = addStateNode(ctx.doc, STATE_NODE, {
        at: { x: point.x - size.width / 2, y: point.y - size.height / 2 },
        exact: true,
        parent: parent && hasChildren(stateTree(ctx.doc), parent) ? parent : null,
      });
      return { command, select: nodeId, edit: { nodeId, fresh: true } };
    },
    textExports: [
      {
        id: 'plantuml',
        label: 'PlantUML',
        extension: 'puml',
        mimeType: 'text/plain',
        export: toPlantUmlState,
      },
      {
        id: 'mermaid',
        label: 'Mermaid',
        extension: 'mmd',
        mimeType: 'text/plain',
        export: toMermaidState,
      },
    ],
    textImports: [
      {
        id: 'plantuml-state',
        label: t('import.plantuml'),
        extensions: ['puml', 'plantuml', 'txt'],
        placeholder: t('import.plantumlPlaceholder'),
        import: fromPlantUmlState,
      },
      {
        id: 'mermaid-state',
        label: t('import.mermaid'),
        extensions: ['mmd', 'mermaid', 'md', 'txt'],
        placeholder: t('import.mermaidPlaceholder'),
        import: fromMermaidState,
      },
    ],
    ...stateDrawings,
  };
}
