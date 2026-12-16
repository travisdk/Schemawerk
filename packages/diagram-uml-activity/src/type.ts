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
  freeformClipboard,
  freeformKeyboard,
  freeformLineStylesWith,
  moveNodes,
  placementPoint,
  selectedNode,
} from '@schemawerk/uml-common';
import { arrangeActivity } from './arrange';
import {
  addActivityNode,
  connectFlow,
  deleteActivityElement,
  laneAt,
  resizeLane,
  moveActivityElement,
  setActivityText,
  setGuard,
} from './commands';
import {
  ACTION_NODE,
  ACTIVITY_CONNECTION_KINDS,
  BAR_NODE,
  CONTROL_FLOW,
  DECISION_NODE,
  END_NODE,
  FLOW_END_NODE,
  LANE_NODE,
  START_NODE,
  UML_ACTIVITY_TYPE_ID,
} from './constants';
import {
  LANE_STYLE,
  laneExtra,
  laneOf,
  layoutActivityDiagram,
  measureActivityNode,
} from './layout';
import { t } from './messages';

/** Hvor meget Bredere/Smallere ændrer en bane. */
const LANE_STEP = 40;

const selectedLane = (ctx: EditorContext) => {
  const node = selectedNode(ctx);
  return node?.type === LANE_NODE ? node : undefined;
};
import { fromMermaidActivity, toMermaidActivity } from './mermaid';
import { activityDrawings } from './overview';
import { validateActivityDiagram } from './validate';

function below(ctx: EditorContext, type: string): Point {
  const size = measureActivityNode({ id: '?', type, text: t('default.action'), data: {} });
  const rect = ctx.selection ? ctx.layout.nodes.get(ctx.selection) : undefined;
  if (rect && selectedNode(ctx)?.type !== LANE_NODE) {
    return { x: rect.x + rect.width / 2 - size.width / 2, y: rect.y + rect.height + 64 };
  }
  return placementPoint(ctx, size);
}

/**
 * Nyt element under det valgte, i samme bane og forbundet med et kontrolflow,
 * så forløbet kan bygges med tastaturet. Er en bane valgt, lægges det i banen.
 */
function addEffect(type: string) {
  return (ctx: EditorContext): EditorEffect | null => {
    const from = selectedNode(ctx);
    const lane = from?.type === LANE_NODE ? from.id : from ? laneOf(from) : null;
    let at = below(ctx, type);
    if (from?.type === LANE_NODE) {
      const rect = ctx.layout.nodes.get(from.id);
      if (rect)
        at = { x: rect.x + LANE_STYLE.padding, y: rect.y + rect.height - LANE_STYLE.padding };
    }
    const added = addActivityNode(ctx.doc, type, { at, lane });
    const afterAdd = added.command.apply(ctx.doc).doc;
    const link =
      from && from.type !== LANE_NODE ? connectFlow(afterAdd, from.id, added.nodeId) : null;
    const command = link
      ? composite(added.command.label, [added.command, link.command])
      : added.command;
    const nodeId = added.nodeId;
    return type === ACTION_NODE
      ? { command, select: nodeId, edit: { nodeId, fresh: true } }
      : { command, select: nodeId };
  };
}

function newLaneEffect(ctx: EditorContext): EditorEffect {
  const lanes = ctx.doc.nodes.filter((n) => n.type === LANE_NODE);
  const rects = lanes.map((l) => ctx.layout.nodes.get(l.id)).filter((r) => r !== undefined);
  const right = rects.length > 0 ? Math.max(...rects.map((r) => r.x + r.width)) : null;
  const top = rects.length > 0 ? Math.min(...rects.map((r) => r.y)) : null;
  const at =
    right !== null && top !== null
      ? { x: right, y: top }
      : placementPoint(ctx, { width: LANE_STYLE.emptyWidth, height: LANE_STYLE.emptyHeight });
  const { command, nodeId } = addActivityNode(ctx.doc, LANE_NODE, {
    at,
    text: t('default.laneNumbered', { number: lanes.length + 1 }),
  });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

function removeEffect(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteActivityElement(ctx.doc, ctx.selection);
  return command ? { command, select: null } : null;
}

function moveEffect(ctx: EditorContext, id: string, to: Point): EditorEffect | null {
  const command = moveActivityElement(ctx.doc, id, to);
  return command ? { command, select: id } : { select: id };
}

/** Flyt og slet mange: svømmebaner først (de flytter deres medlemmer med), resten mod ét layout. */
const bulkEdits = {
  moveElements: bulkMove((doc, layout, id, to) => moveActivityElement(doc, id, to, layout), {
    layout: (doc) => layoutActivityDiagram(doc),
    contents: (doc, id) =>
      doc.nodes.some((n) => n.id === id && n.type === LANE_NODE)
        ? doc.nodes.filter((n) => laneOf(n) === id).map((n) => n.id)
        : null,
  }),
  deleteElements: bulkDelete((doc, _layout, id) => deleteActivityElement(doc, id)),
};

const newAction = addEffect(ACTION_NODE);

const actions: readonly DiagramAction[] = [
  {
    id: 'add-action',
    menu: 'both',
    placeable: true,
    label: t('action.newAction'),
    icon: 'square-plus',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newAction,
  },
  {
    id: 'add-decision',
    menu: 'both',
    placeable: true,
    icon: 'diamond',
    group: t('action.controlGroup'),
    label: t('action.decision'),
    isEnabled: () => true,
    run: addEffect(DECISION_NODE),
  },
  {
    id: 'add-bar',
    menu: 'both',
    placeable: true,
    icon: 'columns',
    group: t('action.controlGroup'),
    label: t('action.forkJoin'),
    isEnabled: () => true,
    run: addEffect(BAR_NODE),
  },
  {
    id: 'add-start',
    menu: 'canvas',
    placeable: true,
    icon: 'circle',
    group: t('action.controlGroup'),
    label: t('action.initial'),
    isEnabled: () => true,
    run: addEffect(START_NODE),
  },
  {
    id: 'add-end',
    menu: 'both',
    placeable: true,
    icon: 'circle-dot',
    group: t('action.controlGroup'),
    label: t('action.final'),
    isEnabled: () => true,
    run: addEffect(END_NODE),
  },
  {
    id: 'add-flow-end',
    menu: 'both',
    placeable: true,
    icon: 'circle',
    group: t('action.controlGroup'),
    label: t('action.flowFinal'),
    isEnabled: () => true,
    run: addEffect(FLOW_END_NODE),
  },
  {
    id: 'add-lane',
    menu: 'canvas',
    label: t('action.newLane'),
    icon: 'columns',
    isEnabled: () => true,
    run: newLaneEffect,
  },
  ...(
    [
      ['lane-wider', t('action.laneWider'), 'wider', 1],
      ['lane-narrower', t('action.laneNarrower'), 'narrower', -1],
    ] as const
  ).map(([id, label, icon, sign]): DiagramAction => ({
    id,
    menu: 'element',
    label,
    icon,
    group: t('action.laneGroup'),
    isEnabled: (ctx) => {
      const lane = selectedLane(ctx);
      return Boolean(lane && (sign > 0 || laneExtra(lane).right + laneExtra(lane).left > 0));
    },
    run: (ctx) => {
      const lane = selectedLane(ctx);
      const rect = lane ? ctx.layout.nodes.get(lane.id) : undefined;
      if (!lane || !rect) return null;
      // Smallere: først luften til højre, så til venstre.
      const step = LANE_STEP * sign;
      const extra = laneExtra(lane);
      const fromRight = sign > 0 ? step : -Math.min(LANE_STEP, extra.right);
      const fromLeft = sign > 0 ? 0 : Math.min(LANE_STEP + fromRight, extra.left);
      const command = resizeLane(ctx.doc, lane.id, {
        ...rect,
        x: rect.x + fromLeft,
        width: rect.width + fromRight - fromLeft,
      });
      return command ? { command } : null;
    },
  })),
  {
    id: 'lane-fit',
    menu: 'element',
    label: t('action.laneFit'),
    icon: 'columns',
    group: t('action.laneGroup'),
    isEnabled: (ctx) => {
      const lane = selectedLane(ctx);
      return Boolean(lane && laneExtra(lane).left + laneExtra(lane).right > 0);
    },
    run: (ctx) => {
      const lane = selectedLane(ctx);
      const rect = lane ? ctx.layout.nodes.get(lane.id) : undefined;
      if (!lane || !rect) return null;
      const extra = laneExtra(lane);
      const command = resizeLane(ctx.doc, lane.id, {
        ...rect,
        x: rect.x + extra.left,
        width: rect.width - extra.left - extra.right,
      });
      return command ? { command } : null;
    },
  },
  {
    id: 'delete',
    label: t('action.delete'),
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) =>
      Boolean(
        ctx.selection && (selectedNode(ctx) ?? ctx.doc.edges.some((e) => e.id === ctx.selection)),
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
      const command = moveNodes(ctx.doc, arrangeActivity(ctx.doc));
      return command ? { command } : null;
    },
  },
];

export function createUmlActivityType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: UML_ACTIVITY_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'workflow',
    createEmptyDocument(options = {}) {
      let doc = createDocument({
        id: options.id ?? createId('doc'),
        diagramType: UML_ACTIVITY_TYPE_ID,
        title: options.title ?? t('type.untitled'),
        ...(options.now ? { now: options.now } : {}),
      });
      const start = addActivityNode(doc, START_NODE, { at: { x: 48, y: 0 }, exact: true });
      doc = start.command.apply(doc).doc;
      const action = addActivityNode(doc, ACTION_NODE, { at: { x: 0, y: 88 }, exact: true });
      doc = action.command.apply(doc).doc;
      const link = connectFlow(doc, start.nodeId, action.nodeId);
      return link ? link.command.apply(doc).doc : doc;
    },
    layout: (doc, options) => layoutActivityDiagram(doc, options),
    validate: validateActivityDiagram,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: [
      ...freeformKeyboard({ remove: removeEffect, move: moveEffect }),
      { key: 'Insert', description: t('key.newAction'), run: newAction },
    ],
    actions,
    hints: [t('hint.dragDot'), t('hint.dragIntoLane'), t('hint.edit')],
    editText(ctx, id, text) {
      if (ctx.doc.nodes.some((n) => n.id === id)) return setActivityText(ctx.doc, id, text);
      return setGuard(ctx.doc, id, text);
    },
    canEditText(doc, id) {
      const node = doc.nodes.find((n) => n.id === id);
      if (node) return node.type === ACTION_NODE || node.type === LANE_NODE;
      return doc.edges.some((e) => e.id === id && e.type === CONTROL_FLOW);
    },
    defaultSelection: (doc) =>
      doc.nodes.find((n) => n.type === ACTION_NODE)?.id ?? doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    ...freeformClipboard,
    ...freeformLineStylesWith(actions, 'add-action', 'add-decision', 'add-bar', 'add-end'),
    moveNode: moveEffect,
    ...bulkEdits,
    resizeNode(ctx, id, bounds) {
      const command = resizeLane(ctx.doc, id, bounds);
      return command ? { command, select: id } : null;
    },
    connectionKinds: ACTIVITY_CONNECTION_KINDS,
    connect(ctx, sourceId, targetId) {
      const result = connectFlow(ctx.doc, sourceId, targetId);
      return result ? { command: result.command, select: result.edgeId } : null;
    },
    createAt(ctx, point) {
      const size = measureActivityNode({
        id: '?',
        type: ACTION_NODE,
        text: t('default.action'),
        data: {},
      });
      const { command, nodeId } = addActivityNode(ctx.doc, ACTION_NODE, {
        at: { x: point.x - size.width / 2, y: point.y - size.height / 2 },
        exact: true,
        lane: laneAt(ctx.doc, point),
      });
      return { command, select: nodeId, edit: { nodeId, fresh: true } };
    },
    textExports: [
      {
        id: 'mermaid',
        label: 'Mermaid',
        extension: 'mmd',
        mimeType: 'text/plain',
        export: toMermaidActivity,
      },
    ],
    textImports: [
      {
        id: 'mermaid-activity',
        label: t('import.mermaid'),
        extensions: ['mmd', 'mermaid', 'md', 'txt'],
        placeholder: t('import.mermaidPlaceholder'),
        import: fromMermaidActivity,
      },
    ],
    ...activityDrawings,
  };
}
