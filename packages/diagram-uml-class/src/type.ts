// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramAction,
  type DiagramType,
  type EditorContext,
  type EditorEffect,
} from '@schemawerk/core';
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
} from '@schemawerk/uml-common';
import {
  addClass,
  addNote,
  changeRelationKind,
  connectElements,
  setClassText,
  setNoteText,
  setRelationText,
  type RelationText,
} from './commands';
import {
  arrangeDirection,
  CLASS_CONNECTION_KINDS,
  CLASS_NODE,
  NOTE_NODE,
  relationOf,
  UML_CLASS_TYPE_ID,
} from './constants';
import { layoutClassDiagram, measureClass } from './layout';
import { fromMermaidClass, toMermaidClass } from './mermaid';
import { fromPlantUml, toPlantUml } from './plantuml';
import { renderClassDiagramSvg } from './svg';
import { validateClassDiagram } from './validate';

/** Hvor et nyt element skal lægges: til højre for det valgte, ellers midt i visningen. */
function newElementPoint(ctx: EditorContext): { x: number; y: number } {
  const selected = ctx.selection ? ctx.layout.nodes.get(ctx.selection) : undefined;
  if (selected) return { x: selected.x + selected.width + 64, y: selected.y };
  return placementPoint(ctx, { width: 160, height: 90 });
}

export function newClassEffect(ctx: EditorContext): EditorEffect {
  const { command, nodeId } = addClass(ctx.doc, { at: newElementPoint(ctx) });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function newNoteEffect(ctx: EditorContext): EditorEffect {
  const { command, nodeId } = addNote(ctx.doc, { at: newElementPoint(ctx) });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function arrangeEffect(ctx: EditorContext): EditorEffect | null {
  const positions = arrangeLayered(
    [...ctx.layout.nodes.values()].map((n) => ({ id: n.id, width: n.width, height: n.height })),
    ctx.doc.edges.map((e) => ({
      source: e.source,
      target: e.target,
      direction: arrangeDirection(e.type),
    })),
  );
  const command = moveNodes(ctx.doc, positions);
  return command ? { command } : null;
}

const selectedEdge = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.edges.find((e) => e.id === ctx.selection) : undefined;

const actions: readonly DiagramAction[] = [
  {
    id: 'add-class',
    menu: 'canvas',
    placeable: true,
    label: 'Ny klasse',
    icon: 'square-plus',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newClassEffect,
  },
  {
    id: 'add-note',
    menu: 'canvas',
    placeable: true,
    label: 'Ny note',
    icon: 'note',
    isEnabled: () => true,
    run: newNoteEffect,
  },
  {
    id: 'delete',
    label: 'Slet',
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) => Boolean(selectedNode(ctx) ?? selectedEdge(ctx)),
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

/** Laver klassediagram-typen med de givne (platformsspecifikke) komponenter. */
export function createUmlClassType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: UML_CLASS_TYPE_ID,
    displayName: 'UML-klassediagram',
    description: 'Klasser, interfaces, relationer og noter',
    icon: 'box',
    createEmptyDocument(options = {}) {
      const empty = createDocument({
        id: options.id ?? createId('doc'),
        diagramType: UML_CLASS_TYPE_ID,
        title: options.title ?? 'Unavngivet klassediagram',
        ...(options.now ? { now: options.now } : {}),
      });
      const size = measureClass({ id: '?', type: CLASS_NODE, text: 'Klasse', data: {} });
      const { command } = addClass(empty, {
        at: { x: -size.width / 2, y: -size.height / 2 },
        exact: true,
        spec: { name: 'Klasse' },
      });
      return command.apply(empty).doc;
    },
    layout: layoutClassDiagram,
    validate: validateClassDiagram,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: [
      ...freeformKeyboard(),
      { key: 'Insert', description: 'Ny klasse', run: newClassEffect },
    ],
    actions,
    hints: [
      'Dobbeltklik: ny klasse',
      'Træk fra en prik: ny relation',
      'Enter/F2: redigér',
      'Piletaster: flyt',
    ],
    editOnType: false,
    editText(ctx, id, text) {
      const node = ctx.doc.nodes.find((n) => n.id === id);
      if (node?.type === CLASS_NODE) return setClassText(ctx.doc, id, text);
      if (node?.type === NOTE_NODE) return setNoteText(ctx.doc, id, text);
      if (ctx.doc.edges.some((e) => e.id === id)) {
        let parsed: RelationText;
        try {
          parsed = JSON.parse(text) as RelationText;
        } catch {
          parsed = { label: text };
        }
        return setRelationText(ctx.doc, id, parsed);
      }
      return null;
    },
    canEditText(doc, id) {
      if (doc.nodes.some((n) => n.id === id)) return true;
      const edge = doc.edges.find((e) => e.id === id);
      return Boolean(edge && relationOf(edge.type)?.labels !== 'none');
    },
    defaultSelection: (doc) => doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    ...freeformClipboard,
    ...freeformLineStyles,
    moveNode(ctx, id, position) {
      const command = moveNodeTo(ctx.doc, id, position);
      return command ? { command, select: id } : { select: id };
    },
    connectionKinds: CLASS_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId, kind) {
      const result = connectElements(ctx.doc, sourceId, targetId, kind);
      return result ? { command: result.command, select: result.edgeId } : null;
    },
    selectedConnectionKind(ctx) {
      const edge = selectedEdge(ctx);
      return edge && CLASS_CONNECTION_KINDS.some((k) => k.id === edge.type) ? edge.type : null;
    },
    setConnectionKind(ctx, kind) {
      const edge = selectedEdge(ctx);
      const command = edge ? changeRelationKind(ctx.doc, edge.id, kind) : null;
      return command ? { command } : null;
    },
    createAt(ctx, point) {
      const size = measureClass({ id: '?', type: CLASS_NODE, text: 'Klasse', data: {} });
      const { command, nodeId } = addClass(ctx.doc, {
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
        export: toPlantUml,
      },
      {
        id: 'mermaid',
        label: 'Mermaid',
        extension: 'mmd',
        mimeType: 'text/plain',
        export: toMermaidClass,
      },
    ],
    textImports: [
      {
        id: 'plantuml',
        label: 'PlantUML (klasse)',
        extensions: ['puml', 'plantuml', 'txt'],
        placeholder:
          '@startuml\nclass Kunde {\n  + navn: String\n  --\n  + bestil(): Ordre\n}\nKunde "1" -- "0..*" Ordre : afgiver\n@enduml',
        import: fromPlantUml,
      },
      {
        id: 'mermaid-class',
        label: 'Mermaid (klasse)',
        extensions: ['mmd', 'mermaid', 'md', 'txt'],
        placeholder:
          'classDiagram\n  class Kunde {\n    +navn: String\n    +bestil() Ordre\n  }\n  Kunde "1" -- "0..*" Ordre : afgiver',
        import: fromMermaidClass,
      },
    ],
    renderSvg: renderClassDiagramSvg,
  };
}
