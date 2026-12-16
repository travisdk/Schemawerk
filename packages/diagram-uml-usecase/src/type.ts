// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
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
  freeformClipboard,
  freeformKeyboard,
  freeformLineStylesWith,
  moveNodes,
  placementPoint,
} from '@schemawerk/uml-common';
import { arrangeUseCases } from './arrange';
import {
  addActor,
  addSystem,
  addUseCase,
  changeUseCaseKind,
  connectUseCase,
  deleteUseCaseElement,
  moveElement,
  renameElement,
  setAssociationLabel,
  systemAt,
} from './commands';
import {
  ACTOR_NODE,
  ASSOCIATION,
  SYSTEM_NODE,
  UML_USECASE_TYPE_ID,
  USECASE_CONNECTION_KINDS,
  USECASE_NODE,
  USECASE_RELATIONS,
} from './constants';
import { layoutUseCaseDiagram, measureUseCaseNode, SYSTEM_STYLE, systemOf } from './layout';
import { fromPlantUmlUseCase, toPlantUmlUseCase } from './plantuml';
import { useCaseDrawings } from './overview';
import { validateUseCaseDiagram } from './validate';
import { t } from './messages';

const selected = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.nodes.find((n) => n.id === ctx.selection) : undefined;

function besideSelection(ctx: EditorContext, size: { width: number; height: number }): Point {
  const node = selected(ctx);
  const rect = node ? ctx.layout.nodes.get(node.id) : undefined;
  if (rect && node?.type !== SYSTEM_NODE) return { x: rect.x + rect.width + 60, y: rect.y };
  return placementPoint(ctx, size);
}

function fresh(command: EditorEffect['command'], nodeId: string): EditorEffect {
  return { ...(command ? { command } : {}), select: nodeId, edit: { nodeId, fresh: true } };
}

export function newActorEffect(ctx: EditorContext): EditorEffect {
  const size = measureUseCaseNode({
    id: '?',
    type: ACTOR_NODE,
    text: t('default.actor'),
    data: {},
  });
  const { command, nodeId } = addActor(ctx.doc, { at: besideSelection(ctx, size) });
  return fresh(command, nodeId);
}

/** Ny use case: i den valgte systemgrænse (under dens use cases) eller ved siden af markeringen. */
export function newUseCaseEffect(ctx: EditorContext): EditorEffect {
  const node = selected(ctx);
  const size = measureUseCaseNode({
    id: '?',
    type: USECASE_NODE,
    text: t('default.useCase'),
    data: {},
  });
  if (node?.type === SYSTEM_NODE) {
    const rect = ctx.layout.nodes.get(node.id);
    const at = rect
      ? {
          x: rect.x + rect.width / 2 - size.width / 2,
          y: rect.y + rect.height - SYSTEM_STYLE.padding,
        }
      : placementPoint(ctx, size);
    const { command, nodeId } = addUseCase(ctx.doc, { at, system: node.id });
    return fresh(command, nodeId);
  }
  const { command, nodeId } = addUseCase(ctx.doc, { at: besideSelection(ctx, size) });
  return fresh(command, nodeId);
}

export function newSystemEffect(ctx: EditorContext): EditorEffect {
  const at = placementPoint(ctx, {
    width: SYSTEM_STYLE.emptyWidth,
    height: SYSTEM_STYLE.emptyHeight,
  });
  const { command, nodeId } = addSystem(ctx.doc, { at });
  return fresh(command, nodeId);
}

function removeEffect(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteUseCaseElement(ctx.doc, ctx.selection);
  return command ? { command, select: null } : null;
}

function moveEffect(ctx: EditorContext, id: string, to: Point): EditorEffect | null {
  const command = moveElement(ctx.doc, id, to);
  return command ? { command, select: id } : { select: id };
}

/** Flyt og slet mange: systemgrænser først (de flytter deres use cases med), resten mod ét layout. */
const bulkEdits = {
  moveElements: bulkMove((doc, layout, id, to) => moveElement(doc, id, to, layout), {
    layout: (doc) => layoutUseCaseDiagram(doc),
    contents: (doc, id) =>
      doc.nodes.some((n) => n.id === id && n.type === SYSTEM_NODE)
        ? doc.nodes.filter((n) => systemOf(n) === id).map((n) => n.id)
        : null,
  }),
  deleteElements: bulkDelete((doc, _layout, id) => deleteUseCaseElement(doc, id)),
};

const actions: readonly DiagramAction[] = [
  {
    id: 'add-actor',
    menu: 'canvas',
    placeable: true,
    label: t('action.newActor'),
    icon: 'user-plus',
    isEnabled: () => true,
    run: newActorEffect,
  },
  {
    id: 'add-usecase',
    menu: 'canvas',
    placeable: true,
    label: t('action.newUseCase'),
    icon: 'plus',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newUseCaseEffect,
  },
  {
    id: 'add-system',
    menu: 'canvas',
    placeable: true,
    label: t('action.newSystem'),
    icon: 'frame',
    isEnabled: () => true,
    run: newSystemEffect,
  },
  {
    id: 'delete',
    label: t('action.delete'),
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) =>
      Boolean(
        ctx.selection && (selected(ctx) ?? ctx.doc.edges.some((e) => e.id === ctx.selection)),
      ),
    run: removeEffect,
  },
  {
    id: 'arrange',
    menu: 'canvas',
    label: t('action.arrange'),
    icon: 'layout',
    isEnabled: (ctx) => ctx.doc.nodes.length > 1,
    run: (ctx) => {
      const command = moveNodes(ctx.doc, arrangeUseCases(ctx.doc));
      return command ? { command } : null;
    },
  },
];

export function createUmlUseCaseType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: UML_USECASE_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'users',
    createEmptyDocument(options = {}) {
      let doc = createDocument({
        id: options.id ?? createId('doc'),
        diagramType: UML_USECASE_TYPE_ID,
        title: options.title ?? t('type.untitled'),
        ...(options.now ? { now: options.now } : {}),
      });
      const system = addSystem(doc, { at: { x: 0, y: 0 }, text: t('default.system') });
      doc = system.command.apply(doc).doc;
      const useCase = addUseCase(doc, {
        at: { x: 0, y: SYSTEM_STYLE.title + SYSTEM_STYLE.padding },
        exact: true,
        system: system.nodeId,
      });
      doc = useCase.command.apply(doc).doc;
      const actor = addActor(doc, {
        at: { x: -220, y: SYSTEM_STYLE.title + SYSTEM_STYLE.padding - 12 },
        exact: true,
      });
      doc = actor.command.apply(doc).doc;
      const link = connectUseCase(doc, actor.nodeId, useCase.nodeId, ASSOCIATION);
      return link ? link.command.apply(doc).doc : doc;
    },
    layout: (doc, options) => layoutUseCaseDiagram(doc, options),
    validate: validateUseCaseDiagram,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: [
      ...freeformKeyboard({ remove: removeEffect, move: moveEffect }),
      { key: 'Insert', description: t('key.newUseCase'), run: newUseCaseEffect },
    ],
    actions,
    hints: [t('hint.doubleClick'), t('hint.dragDot'), t('hint.dragIntoSystem'), t('hint.rename')],
    editText(ctx, id, text) {
      if (ctx.doc.nodes.some((n) => n.id === id)) return renameElement(ctx.doc, id, text);
      return setAssociationLabel(ctx.doc, id, text);
    },
    canEditText(doc, id) {
      if (doc.nodes.some((n) => n.id === id)) return true;
      const edge = doc.edges.find((e) => e.id === id);
      return Boolean(edge && USECASE_RELATIONS[edge.type]?.style.labels !== 'none');
    },
    defaultSelection: (doc) => doc.nodes.find((n) => n.type !== SYSTEM_NODE)?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    ...freeformClipboard,
    ...freeformLineStylesWith(actions, 'add-usecase', 'add-actor'),
    moveNode: moveEffect,
    ...bulkEdits,
    connectionKinds: USECASE_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId, kind) {
      const result = connectUseCase(ctx.doc, sourceId, targetId, kind);
      return result ? { command: result.command, select: result.edgeId } : null;
    },
    selectedConnectionKind(ctx) {
      const edge = ctx.selection ? ctx.doc.edges.find((e) => e.id === ctx.selection) : undefined;
      return edge?.type ?? null;
    },
    setConnectionKind(ctx, kind) {
      const command = ctx.selection ? changeUseCaseKind(ctx.doc, ctx.selection, kind) : null;
      return command ? { command } : null;
    },
    createAt(ctx, point) {
      const size = measureUseCaseNode({
        id: '?',
        type: USECASE_NODE,
        text: t('default.useCase'),
        data: {},
      });
      const { command, nodeId } = addUseCase(ctx.doc, {
        at: { x: point.x - size.width / 2, y: point.y - size.height / 2 },
        exact: true,
        system: systemAt(ctx.doc, point),
      });
      return fresh(command, nodeId);
    },
    textExports: [
      {
        id: 'plantuml',
        label: 'PlantUML',
        extension: 'puml',
        mimeType: 'text/plain',
        export: toPlantUmlUseCase,
      },
    ],
    textImports: [
      {
        id: 'plantuml-usecase',
        label: t('import.plantuml'),
        extensions: ['puml', 'plantuml', 'txt'],
        placeholder: t('import.plantumlPlaceholder'),
        import: fromPlantUmlUseCase,
      },
    ],
    ...useCaseDrawings,
  };
}
