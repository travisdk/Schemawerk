// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createDocument,
  createId,
  setNodeText,
  type ConnectionKind,
  type DiagramAction,
  type DiagramDocument,
  type DiagramType,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import {
  deleteSelection,
  freeformClipboard,
  freeformKeyboard,
  moveNodeTo,
  moveNodes,
  selectedNode,
} from '@schemawerk/uml-common';
import { SHAPE_IDS, type ShapeId } from '@schemawerk/shapes';
import { arrangeFlowchart } from './arrange';
import { addShape, connectFlow, setArrowText, setDirection } from './commands';
import { FLOW_EDGE, FLOWCHART_TYPE_ID } from './constants';
import { layoutFlowchart, measureShape } from './layout';
import { t } from './messages';
import { directionOf, isFlow, isShape, outgoingOf, roleOf, shapeOf } from './model';
import { renderFlowchartSvg } from './svg';
import { validateFlowchart } from './validate';

/** Den tomme figur der placeres under det valgte, forbundet med en pil fra det valgte. */
function addBelow(
  ctx: EditorContext,
  shape: ShapeId,
  role: 'start' | 'end' | null = null,
): EditorEffect {
  const from = selectedNode(ctx);
  const rect = from ? ctx.layout.nodes.get(from.id) : undefined;
  const at = rect ? { x: rect.x, y: rect.y + rect.height + 48 } : { x: 0, y: 0 };
  const added = addShape(shape, defaultText(shape, role), { x: at.x, y: at.y }, role);
  const afterAdd = added.command.apply(ctx.doc).doc;
  const link =
    from && isShape(from)
      ? connectFlow(afterAdd, from.id, added.nodeId, labelForNew(afterAdd, from.id, shape))
      : null;
  const command = link
    ? composite(added.command.label, [added.command, link.command])
    : added.command;
  return { command, select: added.nodeId, edit: { nodeId: added.nodeId, fresh: true } };
}

function defaultText(shape: ShapeId, role: 'start' | 'end' | null): string {
  if (role === 'start') return t('default.start');
  if (role === 'end') return t('default.end');
  if (shape === 'decision') return t('default.decision');
  if (shape === 'document' || shape === 'multi-document') return t('default.document');
  if (shape === 'database') return t('default.database');
  if (shape === 'io') return t('default.io');
  if (shape === 'annotation') return t('default.annotation');
  return t('default.process');
}

/**
 * Teksten på den næste pil ud fra en beslutning: første gang «Ja», anden gang «Nej». Andre figurer
 * og flere grene får ingen tekst, medmindre man selv skriver den.
 */
function labelForNew(doc: DiagramDocument, source: string, _shape: ShapeId): string | null {
  const node = doc.nodes.find((n) => n.id === source);
  if (!node || shapeOf(node) !== 'decision') return null;
  const count = outgoingOf(doc, source).length;
  if (count === 0) return t('relation.yes');
  if (count === 1) return t('relation.no');
  return null;
}

const SHAPE_ACTIONS: readonly DiagramAction[] = SHAPE_IDS.filter(
  (id) => id !== 'text' && id !== 'line',
).map((shape): DiagramAction => ({
  id: `add-${shape}`,
  menu: 'both',
  placeable: true,
  group: t('action.group.shapes'),
  label: t(`shape.${shape}`),
  isEnabled: () => true,
  run: (ctx) => addBelow(ctx, shape),
}));

function arrangeEffect(ctx: EditorContext): EditorEffect | null {
  const layout = layoutFlowchart(ctx.doc);
  const sizes = new Map(
    [...layout.nodes].map(([id, n]) => [id, { width: n.width, height: n.height }]),
  );
  const command = moveNodes(ctx.doc, arrangeFlowchart(ctx.doc, sizes, directionOf(ctx.doc)));
  return command ? { command } : null;
}

function directionEffect(direction: 'down' | 'right') {
  return (ctx: EditorContext): EditorEffect | null => {
    const layout = layoutFlowchart(ctx.doc);
    const sizes = new Map(
      [...layout.nodes].map(([id, n]) => [id, { width: n.width, height: n.height }]),
    );
    const command = setDirection(ctx.doc, direction, arrangeFlowchart(ctx.doc, sizes, direction));
    return command ? { command } : null;
  };
}

const actions: readonly DiagramAction[] = [
  ...SHAPE_ACTIONS,
  {
    id: 'add-start',
    menu: 'both',
    placeable: true,
    group: t('action.group.shapes'),
    label: t('action.start'),
    isEnabled: () => true,
    run: (ctx) => addBelow(ctx, 'terminator', 'start'),
  },
  {
    id: 'add-end',
    menu: 'both',
    placeable: true,
    group: t('action.group.shapes'),
    label: t('action.end'),
    isEnabled: () => true,
    run: (ctx) => addBelow(ctx, 'terminator', 'end'),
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
    id: 'arrange-down',
    menu: 'canvas',
    label: t('action.arrangeDown'),
    isEnabled: () => true,
    checked: (ctx) => directionOf(ctx.doc) === 'down',
    run: directionEffect('down'),
  },
  {
    id: 'arrange-right',
    menu: 'canvas',
    label: t('action.arrangeRight'),
    isEnabled: () => true,
    checked: (ctx) => directionOf(ctx.doc) === 'right',
    run: directionEffect('right'),
  },
];

const removeEffect = (ctx: EditorContext): EditorEffect | null => deleteSelection(ctx);

const moveEffect = (ctx: EditorContext, id: string, to: Point): EditorEffect | null => {
  const command = moveNodeTo(ctx.doc, id, to);
  return command ? { command, select: id } : { select: id };
};

/** Et nyt flowchart med start, et trin, en beslutning med «Ja» og «Nej», og en slut. */
function emptyDocument(doc: DiagramDocument): DiagramDocument {
  const steps: [ShapeId, string, 'start' | 'end' | null, Point][] = [
    ['terminator', t('default.start'), 'start', { x: 0, y: 0 }],
    ['process', t('default.process'), null, { x: 0, y: 112 }],
    ['decision', t('default.decision'), null, { x: 0, y: 224 }],
    ['terminator', t('default.end'), 'end', { x: 0, y: 352 }],
  ];
  let current = doc;
  const ids: string[] = [];
  for (const [shape, text, role, at] of steps) {
    const added = addShape(shape, text, at, role);
    current = added.command.apply(current).doc;
    ids.push(added.nodeId);
  }
  const pairs: [number, number, string | null][] = [
    [0, 1, null],
    [1, 2, null],
    [2, 3, t('relation.yes')],
    [2, 1, t('relation.no')],
  ];
  for (const [from, to, label] of pairs) {
    const link = connectFlow(current, ids[from] ?? '', ids[to] ?? '', label);
    if (link) current = link.command.apply(current).doc;
  }
  return current;
}

/** Redigering af tekst: figurens tekst, eller en pils tekst. */
function editTextEffect(ctx: EditorContext, id: string, text: string) {
  if (ctx.doc.nodes.some((n) => n.id === id)) return setNodeText(id, text);
  return setArrowText(ctx.doc, id, text);
}

/** Forbindelse fra en figur til en anden; teksten følger beslutningsreglen. */
function connectEffect(
  ctx: EditorContext,
  sourceId: string,
  targetId: string,
): EditorEffect | null {
  const source = ctx.doc.nodes.find((n) => n.id === sourceId);
  const label = source ? labelForNew(ctx.doc, sourceId, shapeOf(source)) : null;
  const result = connectFlow(ctx.doc, sourceId, targetId, label);
  return result ? { command: result.command, select: result.edgeId } : null;
}

/** Ny figur med trin-figuren, midt under musen. */
function createAtEffect(_ctx: EditorContext, point: Point): EditorEffect {
  const size = measureShape({ text: t('default.process'), data: {} }, 'process');
  const added = addShape('process', t('default.process'), {
    x: point.x - size.width / 2,
    y: point.y - size.height / 2,
  });
  return {
    command: added.command,
    select: added.nodeId,
    edit: { nodeId: added.nodeId, fresh: true },
  };
}

const keyboardBindings = () => [
  ...freeformKeyboard({ remove: removeEffect, move: moveEffect }),
  {
    key: 'Insert',
    description: t('action.group.shapes'),
    run: (ctx: EditorContext) => addBelow(ctx, 'process'),
  },
];

export function createFlowchartType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  const connectionKinds: readonly ConnectionKind[] = [{ id: FLOW_EDGE, label: t('relation.flow') }];
  return {
    id: FLOWCHART_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'workflow',
    createEmptyDocument: (options = {}) =>
      emptyDocument(
        createDocument({
          id: options.id ?? createId('doc'),
          diagramType: FLOWCHART_TYPE_ID,
          title: options.title ?? t('type.untitled'),
          ...(options.now ? { now: options.now } : {}),
        }),
      ),
    layout: (doc, options) => layoutFlowchart(doc, options),
    validate: validateFlowchart,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: keyboardBindings(),
    actions,
    hints: [t('hint.connect')],
    editText: editTextEffect,
    canEditText: (doc, id) =>
      doc.nodes.some((n) => n.id === id && isShape(n)) ||
      doc.edges.some((e) => e.id === id && isFlow(e)),
    defaultSelection: (doc) =>
      doc.nodes.find((n) => roleOf(n) === 'start')?.id ?? doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    ...freeformClipboard,
    moveNode: moveEffect,
    connectionKinds,
    connect: connectEffect,
    createAt: createAtEffect,
    renderSvg: renderFlowchartSvg,
  };
}
