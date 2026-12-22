// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  BY_ID,
  createDocument,
  createId,
  setEdgeData,
  type DiagramAction,
  type DiagramDocument,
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
  freeformBulk,
  freeformClipboard,
  autoSizeAction,
  resizeMethods,
} from '@schemawerk/diagram-common';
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
import { basesCommand, basesToHide, hasHiddenBases } from './bases';
import { layoutClassDiagram, measureClass } from './layout';
import { classDrawings } from './overview';
import { classTypeNames } from './class-types';
import { validateClassDiagram } from './validate';
import { classDropChoices } from './drop-choices';
import { endActionList } from './end-actions';
import { t } from './messages';
import { classResizable } from './resize';
import { classTextFormats } from './text-formats';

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

const ASSOCIATIONS = new Set([
  'uml.association',
  'uml.directed-association',
  'uml.composition',
  'uml.aggregation',
]);
const byIdEdge = (ctx: EditorContext) => {
  const edge = selectedEdge(ctx);
  return edge && ASSOCIATIONS.has(edge.type) ? edge : undefined;
};
const isById = (label: unknown) => typeof label === 'string' && label.startsWith(BY_ID);

const actions: readonly DiagramAction[] = [
  autoSizeAction(classResizable),
  ...endActionList,
  {
    id: 'by-id',
    menu: 'element',
    toolbar: false,
    label: t('action.byId'),
    checked: (ctx) => isById(byIdEdge(ctx)?.data.label),
    isEnabled: (ctx) => byIdEdge(ctx) !== undefined,
    run: (ctx) => {
      const edge = byIdEdge(ctx);
      if (!edge) return null;
      const label = typeof edge.data.label === 'string' ? edge.data.label : '';
      const plain = label.replace(BY_ID, '').trim();
      const next = isById(label) ? plain : `${BY_ID} ${plain}`.trim();
      return { command: setEdgeData(edge.id, 'label', next, t('action.byId')) };
    },
  },
  {
    id: 'add-class',
    menu: 'canvas',
    placeable: true,
    label: t('action.newClass'),
    icon: 'square-plus',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newClassEffect,
  },
  {
    id: 'add-note',
    menu: 'canvas',
    placeable: true,
    label: t('action.newNote'),
    icon: 'note',
    isEnabled: () => true,
    run: newNoteEffect,
  },
  {
    id: 'delete',
    label: t('action.delete'),
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) => Boolean(selectedNode(ctx) ?? selectedEdge(ctx)),
    run: deleteSelection,
  },
  {
    id: 'arrange',
    menu: 'canvas',
    label: t('action.arrange'),
    icon: 'layout',
    isEnabled: (ctx) => ctx.doc.nodes.length > 1,
    run: arrangeEffect,
  },
  {
    id: 'hide-bases',
    label: t('action.hideBases'),
    icon: 'fold',
    checked: (ctx) => hasHiddenBases(ctx.doc),
    isEnabled: (ctx) => hasHiddenBases(ctx.doc) || basesToHide(ctx.doc).length > 0,
    run: (ctx) => ({ command: basesCommand(!hasHiddenBases(ctx.doc)) }),
  },
];

const defaultClassSize = () =>
  measureClass({ id: '?', type: CLASS_NODE, text: t('default.className'), data: {} });

/** Laver klassediagram-typen med de givne (platformsspecifikke) komponenter. */
type EmptyOptions = NonNullable<Parameters<NonNullable<DiagramType['createEmptyDocument']>>[0]>;

function emptyClassDocument(options: EmptyOptions = {}): DiagramDocument {
  const empty = createDocument({
    id: options.id ?? createId('doc'),
    diagramType: UML_CLASS_TYPE_ID,
    title: options.title ?? t('type.untitled'),
    ...(options.now ? { now: options.now } : {}),
  });
  const size = defaultClassSize();
  const { command } = addClass(empty, {
    at: { x: -size.width / 2, y: -size.height / 2 },
    exact: true,
    spec: { name: t('default.className') },
  });
  return command.apply(empty).doc;
}

export function createUmlClassType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: UML_CLASS_TYPE_ID,
    updatableFromCode: true,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'box',
    createEmptyDocument: emptyClassDocument,
    layout: layoutClassDiagram,
    validate: validateClassDiagram,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: [
      ...freeformKeyboard(),
      { key: 'Insert', description: t('key.newClass'), run: newClassEffect },
    ],
    actions,
    hints: [t('hint.doubleClick'), t('hint.dragDot'), t('hint.edit'), t('hint.arrows')],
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
    ...resizeMethods(classResizable),
    ...classDropChoices(actions),
    moveNode(ctx, id, position) {
      const command = moveNodeTo(ctx.doc, id, position);
      return command ? { command, select: id } : { select: id };
    },
    ...freeformBulk,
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
      const size = defaultClassSize();
      const { command, nodeId } = addClass(ctx.doc, {
        at: { x: point.x - size.width / 2, y: point.y - size.height / 2 },
        exact: true,
      });
      return { command, select: nodeId, edit: { nodeId, fresh: true } };
    },
    ...classTextFormats,
    ...classDrawings,
    typeNamesOf: classTypeNames,
  };
}
