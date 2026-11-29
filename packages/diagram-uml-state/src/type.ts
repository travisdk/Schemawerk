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
} from '@diagrammix/core';
import {
  arrangeLayered,
  deleteSelection,
  freeformKeyboard,
  moveNodeTo,
  moveNodes,
  placementPoint,
  selectedNode,
  freeformClipboard,
  freeformLineStyles,
} from '@diagrammix/uml-common';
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
import { layoutStateDiagram, measureStateNode } from './layout';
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

/**
 * Opretter et element under det valgte og forbinder dem med en transition,
 * så forløbet kan bygges med tastaturet (Insert, skriv navn, Ctrl+Enter, Insert …).
 */
function addEffect(type: string) {
  return (ctx: EditorContext): EditorEffect | null => {
    const added = addStateNode(ctx.doc, type, { at: belowSelection(ctx, type) });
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

const newState = addEffect(STATE_NODE);

function arrangeEffect(ctx: EditorContext): EditorEffect | null {
  const positions = arrangeLayered(
    [...ctx.layout.nodes.values()].map((n) => ({ id: n.id, width: n.width, height: n.height })),
    ctx.doc.edges.map((e) => ({ source: e.source, target: e.target, direction: 'down' as const })),
  );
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
    run: deleteSelection,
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
    keyboard: [...freeformKeyboard(), { key: 'Insert', description: 'Ny tilstand', run: newState }],
    actions,
    hints: ['Træk fra en prik: ny transition (også til sig selv)', 'Enter/F2: redigér'],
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
    ...freeformClipboard,
    ...freeformLineStyles,
    moveNode(ctx, id, position) {
      const command = moveNodeTo(ctx.doc, id, position);
      return command ? { command, select: id } : { select: id };
    },
    connectionKinds: STATE_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId) {
      const result = connectStates(ctx.doc, sourceId, targetId);
      return result ? { command: result.command, select: result.edgeId } : null;
    },
    createAt(ctx, point) {
      const size = measureStateNode({ id: '?', type: STATE_NODE, text: 'Tilstand', data: {} });
      const { command, nodeId } = addStateNode(ctx.doc, STATE_NODE, {
        at: { x: point.x - size.width / 2, y: point.y - size.height / 2 },
        exact: true,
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
