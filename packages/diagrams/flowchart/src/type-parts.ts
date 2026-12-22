// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Grupper af typens metoder: forbindelser, redigering, farver og ikoner, baner og flytning.
import type { DiagramType, EditorContext } from '@schemawerk/core';
import {
  bulkDelete,
  bulkMove,
  colorOf,
  findFreeSpot,
  laneOf,
  resizeMethods,
  selectedNode,
} from '@schemawerk/diagram-common';
import { labelForNew } from './add';
import { COLOR_CHOICES } from './colors';
import {
  addShape,
  connectFlow,
  setArrowText,
  setShapeColor,
  setShapeIcon,
  setShapeText,
} from './commands';
import { FLOW_EDGE } from './constants';
import { flowchartLanes } from './lanes';
import { layoutFlowchart } from './layout';
import { measureShape } from './measure';
import { t } from './messages';
import { iconOf, isFlow, isLane, isShape } from './model';
import { flowchartResizable } from './resize';

export const connectionMethods = {
  connectionKinds: [{ id: FLOW_EDGE, label: t('relation.flow') }],
  connect(ctx, sourceId, targetId) {
    const label = labelForNew(ctx.doc, sourceId);
    const result = connectFlow(ctx.doc, sourceId, targetId, label);
    return result ? { command: result.command, select: result.edgeId } : null;
  },
} satisfies Partial<DiagramType>;

export const textMethods = {
  editText(ctx, id, text) {
    return ctx.doc.nodes.some((n) => n.id === id)
      ? setShapeText(ctx.doc, id, text)
      : setArrowText(ctx.doc, id, text);
  },
  canEditText: (doc, id) =>
    doc.nodes.some((n) => n.id === id && (isShape(n) || isLane(n))) ||
    doc.edges.some((e) => e.id === id && isFlow(e)),
} satisfies Partial<DiagramType>;

const colorTarget = (ctx: EditorContext) => {
  const node = selectedNode(ctx);
  return node && isShape(node) ? node : null;
};

export const decorationMethods = {
  colorChoices: COLOR_CHOICES,
  currentColor: (ctx) => colorOf(selectedNode(ctx)?.data.color),
  canSetColor: (ctx) => Boolean(colorTarget(ctx)),
  setColor(ctx, colorId) {
    const node = colorTarget(ctx);
    const command = node ? setShapeColor(ctx.doc, node.id, colorOf(colorId)) : null;
    return command ? { command } : null;
  },
  iconSlot: {
    current: (doc, id) => {
      const node = doc.nodes.find((n) => n.id === id);
      return node ? iconOf(node) : null;
    },
    set(ctx, id, ref) {
      const command = setShapeIcon(ctx.doc, id, ref);
      return command ? { command, select: id } : { select: id };
    },
  },
} satisfies Partial<DiagramType>;

/** Flyt og slet mange: baner tager deres medlemmer med. */
export const bulkMethods = {
  moveElements: bulkMove(
    (doc, layout, id, to) =>
      flowchartLanes.withTidy(doc, flowchartLanes.move(doc, id, to, layout.nodes)),
    {
      layout: (doc) => layoutFlowchart(doc),
      contents: (doc, id) =>
        doc.nodes.some((n) => n.id === id && isLane(n))
          ? doc.nodes.filter((n) => laneOf(n) === id).map((n) => n.id)
          : null,
    },
  ),
  deleteElements: bulkDelete((doc, _layout, id) =>
    flowchartLanes.withTidy(doc, flowchartLanes.remove(doc, id)),
  ),
} satisfies Partial<DiagramType>;

const resize = resizeMethods(flowchartResizable);

export const sizeMethods = {
  ...resize,
  resizeNode(ctx, id, bounds) {
    // Baner har deres egne kanter; alt andet gemmer en valgt størrelse.
    const lane = flowchartLanes.withTidy(ctx.doc, flowchartLanes.resize(ctx.doc, id, bounds));
    if (lane) return { command: lane, select: id };
    return resize.resizeNode(ctx, id, bounds);
  },
} satisfies Partial<DiagramType>;

/** Dobbeltklik på lærredet: et trin med midten i punktet (i banen under musen). */
export const createAt: NonNullable<DiagramType['createAt']> = (ctx, point) => {
  const text = t('default.process');
  const size = measureShape({ id: '?', type: '', text, data: {} });
  const at = { x: point.x - size.width / 2, y: point.y - size.height / 2 };
  const occupied = [...ctx.layout.nodes.values()].filter((n) => n.zIndex === undefined);
  const lane = flowchartLanes.at(ctx.doc, point);
  const added = addShape('process', text, findFreeSpot(occupied, at, size), { lane });
  return {
    command: added.command,
    select: added.nodeId,
    edit: { nodeId: added.nodeId, fresh: true },
  };
};
