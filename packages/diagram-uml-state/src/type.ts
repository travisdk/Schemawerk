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
  freeformKeyboard,
  moveNodes,
  pasteElements,
  placementPoint,
  selectedNode,
  freeformLineStyles,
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
import { renderStateSvg } from './svg';
import { validateStateDiagram } from './validate';

function belowSelection(ctx: EditorContext, type: string): Point {
  const size = measureStateNode({ id: '?', type, text: 'Tilstand', data: {} });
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
    const afterAdd = added.command.apply(ctx.doc).doc;
    const link = from ? connectStates(afterAdd, from.id, added.nodeId) : null;
    const command = link
      ? composite(added.command.label, [added.command, link.command])
      : added.command;
    const nodeId = added.nodeId;
    return type === STATE_NODE
      ? { command, select: nodeId, edit: { nodeId, fresh: true } }
      : { command, select: nodeId };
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
    label: 'Ny tilstand',
    icon: 'square-plus',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newState,
  },
  {
    id: 'add-substate',
    menu: 'element',
    label: 'Ny undertilstand',
    icon: 'square-plus',
    isEnabled: (ctx) => selectedNode(ctx)?.type === STATE_NODE,
    run: addSubstate,
  },
  {
    id: 'add-initial',
    menu: 'canvas',
    placeable: true,
    label: 'Start',
    icon: 'circle',
    isEnabled: () => true,
    run: addEffect(INITIAL_NODE),
  },
  {
    id: 'add-final',
    menu: 'both',
    placeable: true,
    label: 'Slut',
    icon: 'circle-dot',
    isEnabled: () => true,
    run: addEffect(FINAL_NODE),
  },
  {
    id: 'add-choice',
    menu: 'both',
    placeable: true,
    label: 'Valg',
    icon: 'diamond',
    isEnabled: () => true,
    run: addEffect(CHOICE_NODE),
  },
  {
    id: 'delete',
    label: 'Slet',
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
    label: 'Arrangér',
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
    displayName: 'UML-tilstandsdiagram',
    description: 'Tilstande, transitioner og valg',
    icon: 'circle-dot',
    createEmptyDocument(options = {}) {
      let doc = createDocument({
        id: options.id ?? createId('doc'),
        diagramType: UML_STATE_TYPE_ID,
        title: options.title ?? 'Unavngivet tilstandsdiagram',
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
      { key: 'Insert', description: 'Ny tilstand', run: newState },
    ],
    actions,
    hints: [
      'Træk fra en prik: ny transition (også til sig selv)',
      'Træk ind i en tilstand: undertilstand',
      'Enter/F2: redigér',
    ],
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
    ...freeformLineStyles,
    moveNode: moveState,
    movesAlong: (doc, id) => descendantsOf(stateTree(doc), id),
    dropContainer: (ctx, id, position) => landingContainer(ctx.doc, ctx.layout, id, position),
    connectionKinds: STATE_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId) {
      const result = connectStates(ctx.doc, sourceId, targetId);
      return result ? { command: result.command, select: result.edgeId } : null;
    },
    createAt(ctx, point) {
      const size = measureStateNode({ id: '?', type: STATE_NODE, text: 'Tilstand', data: {} });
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
        label: 'PlantUML (tilstand)',
        extensions: ['puml', 'plantuml', 'txt'],
        placeholder:
          '@startuml\n[*] --> Klar\nKlar --> Kører : start\nKører : do / arbejd\nKører --> Klar : stop\nKører --> [*] : færdig\n@enduml',
        import: fromPlantUmlState,
      },
      {
        id: 'mermaid-state',
        label: 'Mermaid (tilstand)',
        extensions: ['mmd', 'mermaid', 'md', 'txt'],
        placeholder:
          'stateDiagram-v2\n  [*] --> Klar\n  Klar --> Koerer : start\n  Koerer : do / arbejd\n  Koerer --> Klar : stop\n  Koerer --> [*] : færdig',
        import: fromMermaidState,
      },
    ],
    renderSvg: renderStateSvg,
  };
}
