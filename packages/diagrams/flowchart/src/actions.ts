// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext } from '@schemawerk/core';
import { autoSizeAction, laneSizeActions, selectedNode } from '@schemawerk/diagram-common';
import { SHAPE_IDS, shapeLabel, type ShapeId } from '@schemawerk/shapes';
import { addAfter } from './add';
import { setShapeKind } from './commands';
import { LANE_NODE } from './constants';
import { arrangeEffect, directionEffect, pickIconEffect, removeEffect } from './effects';
import { canAddLane, newLaneEffect } from './lane-effects';
import { flowchartLanes } from './lanes';
import { t } from './messages';
import { directionOf, isShape, shapeOf } from './model';
import { flowchartResizable } from './resize';

/** Figurerne der kan vælges; tekstboks, linje og blokpil hører til frit tegnede diagrammer. */
export const FLOWCHART_SHAPES: readonly ShapeId[] = SHAPE_IDS.filter(
  (id) => id !== 'text' && id !== 'line' && id !== 'arrow',
);

const selectedShape = (ctx: EditorContext) => {
  const node = selectedNode(ctx);
  return node && isShape(node) ? node : undefined;
};

const addShapeActions: readonly DiagramAction[] = FLOWCHART_SHAPES.map((shape): DiagramAction => ({
  id: `add-${shape}`,
  menu: 'canvas',
  placeable: true,
  group: t('action.group.shapes'),
  label: shapeLabel(shape),
  ...(shape === 'process' ? { shortcut: 'Insert' } : {}),
  isEnabled: () => true,
  run: (ctx) => addAfter(ctx, shape),
}));

const changeShapeActions: readonly DiagramAction[] = FLOWCHART_SHAPES.map(
  (shape): DiagramAction => ({
    id: `shape-${shape}`,
    menu: 'element',
    toolbar: false,
    group: t('action.changeShape'),
    label: shapeLabel(shape),
    checked: (ctx) => {
      const node = selectedShape(ctx);
      return Boolean(node && shapeOf(node) === shape);
    },
    isEnabled: (ctx) => Boolean(selectedShape(ctx)),
    run: (ctx) => {
      const node = selectedShape(ctx);
      const command = node ? setShapeKind(ctx.doc, node.id, shape) : null;
      return command ? { command } : null;
    },
  }),
);

const ends: readonly DiagramAction[] = (['start', 'end'] as const).map((role) => ({
  id: `add-${role}`,
  menu: 'canvas',
  placeable: true,
  group: t('action.group.shapes'),
  label: t(`action.${role}`),
  isEnabled: () => true,
  run: (ctx) => addAfter(ctx, 'terminator', role),
}));

const laneActions: readonly DiagramAction[] = (
  [
    ['add-lane-vertical', 'columns', t('action.laneVertical')],
    ['add-lane-horizontal', 'rows', t('action.laneHorizontal')],
  ] as const
).map(([id, axis, label]) => ({
  id,
  menu: 'canvas',
  label,
  icon: 'columns',
  isEnabled: (ctx) => canAddLane(ctx.doc, axis),
  disabledReason: () => t('reason.laneAxis'),
  run: (ctx) => newLaneEffect(ctx, axis),
}));

const layoutActions: readonly DiagramAction[] = [
  {
    id: 'arrange',
    menu: 'canvas',
    label: t('action.arrange'),
    icon: 'layout',
    isEnabled: (ctx) => ctx.doc.nodes.length > 1,
    run: arrangeEffect,
  },
  ...(
    [
      ['arrange-down', 'down', t('action.arrangeDown')],
      ['arrange-right', 'right', t('action.arrangeRight')],
    ] as const
  ).map(([id, direction, label]): DiagramAction => ({
    id,
    menu: 'canvas',
    label,
    isEnabled: () => true,
    checked: (ctx) => directionOf(ctx.doc) === direction,
    run: directionEffect(direction),
  })),
];

export const flowchartActions: readonly DiagramAction[] = [
  autoSizeAction(flowchartResizable),
  ...addShapeActions,
  ...ends,
  ...changeShapeActions,
  {
    id: 'pick-icon',
    menu: 'element',
    label: t('action.pickIcon'),
    icon: 'smile',
    shortcut: 'Alt+I',
    isEnabled: (ctx) => Boolean(selectedShape(ctx)),
    run: pickIconEffect,
  },
  ...laneActions,
  ...laneSizeActions({
    lanes: flowchartLanes,
    laneType: LANE_NODE,
    labels: {
      wider: t('action.laneWider'),
      narrower: t('action.laneNarrower'),
      fit: t('action.laneFit'),
      group: t('action.laneGroup'),
    },
  }),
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
  ...layoutActions,
];
