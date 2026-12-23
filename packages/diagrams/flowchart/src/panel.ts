// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Sidepanelet: ISO 5807-figurerne og svømmebanen på paletten, og egenskaberne for det markerede.
import {
  commonProperties,
  type EditorContext,
  type EditorEffect,
  type PaletteItem,
  type PanelField,
  type Point,
  type SidePanelSpec,
} from '@schemawerk/core';
import {
  colorField,
  findFreeSpot,
  iconField,
  panelText,
  paletteSpot,
  textField,
} from '@schemawerk/diagram-common';
import { shapeLabel, shapeParts, type ShapeId } from '@schemawerk/shapes';
import { FLOWCHART_SHAPES } from './actions';
import { defaultText } from './add';
import { arrangeFlowchart } from './arrange';
import { COLOR_CHOICES } from './colors';
import {
  addShape,
  setArrowText,
  setDirection,
  setShapeColor,
  setShapeIcon,
  setShapeKind,
  setShapeText,
} from './commands';
import { newLaneEffect } from './lane-effects';
import { flowchartLanes } from './lanes';
import { measureShape } from './measure';
import { t } from './messages';
import { directionOf, iconOf, isFlow, isLane, isShape, labelOf, shapeOf } from './model';

/** Ny figur: hvor den blev sluppet, ellers på en ledig plads midt i udsnittet; i banen under den. */
function addFigure(ctx: EditorContext, shape: ShapeId, at?: Point): EditorEffect {
  const text = defaultText(shape, null);
  const size = measureShape({ id: '?', type: '', text, data: { shape } });
  const wanted = paletteSpot(ctx, size, at);
  const occupied = [...ctx.layout.nodes.values()].filter((n) => n.zIndex === undefined);
  const spot = at ? wanted : findFreeSpot(occupied, wanted, size);
  const centre = { x: spot.x + size.width / 2, y: spot.y + size.height / 2 };
  const added = addShape(shape, text, spot, { lane: flowchartLanes.at(ctx.doc, centre) });
  const tidy = flowchartLanes.withTidy(ctx.doc, added.command) ?? added.command;
  return { command: tidy, select: added.nodeId };
}

const figureItem = (shape: ShapeId): PaletteItem => ({
  id: shape,
  label: shapeLabel(shape),
  preview: { kind: 'shape', width: 44, height: 28, parts: shapeParts(shape, 40, 24) },
  add: (ctx, at) => addFigure(ctx, shape, at),
});

/** Banerne ligger side om side, så den nye får sin plads efter de andre, hvor den end slippes. */
const laneItem: PaletteItem = {
  id: 'lane',
  label: t('panel.lane'),
  preview: { kind: 'icon', icon: 'lucide:columns-3' },
  add: (ctx) => {
    const effect = newLaneEffect(ctx, flowchartLanes.axis(ctx.doc));
    return effect?.command ? { command: effect.command, select: effect.select ?? null } : null;
  },
};

/** Banens navn og forløbets retning (den er fælles for alle baner). */
function laneFields(ctx: EditorContext, id: string, name: string): PanelField[] {
  return [
    textField('name', panelText('panel.name'), name, (doc, value) => setShapeText(doc, id, value)),
    {
      kind: 'select',
      id: 'direction',
      label: panelText('panel.direction'),
      value: directionOf(ctx.doc),
      options: [
        { value: 'down', label: t('panel.down') },
        { value: 'right', label: t('panel.right') },
      ],
      write: (doc, value) => {
        const direction = value === 'right' ? 'right' : 'down';
        if (directionOf(doc) === direction) return null;
        return setDirection(doc, direction, arrangeFlowchart(doc, direction));
      },
    },
  ];
}

/** Egenskaberne for ét element eller én pil. */
function fieldsOf(ctx: EditorContext, id: string): PanelField[] {
  const edge = ctx.doc.edges.find((e) => e.id === id);
  if (edge && isFlow(edge))
    return [
      textField('text', panelText('panel.text'), labelOf(edge), (doc, value) =>
        setArrowText(doc, id, JSON.stringify({ label: value })),
      ),
    ];
  const node = ctx.doc.nodes.find((n) => n.id === id);
  if (node && isLane(node)) return laneFields(ctx, id, node.text);
  if (!node || !isShape(node)) return [];
  return [
    textField(
      'text',
      panelText('panel.text'),
      node.text,
      (doc, value) => setShapeText(doc, id, value),
      true,
    ),
    {
      kind: 'select',
      id: 'shape',
      label: t('panel.shape'),
      value: shapeOf(node),
      options: FLOWCHART_SHAPES.map((shape) => ({ value: shape, label: shapeLabel(shape) })),
      write: (doc, value) => setShapeKind(doc, id, value as ShapeId),
    },
    colorField(COLOR_CHOICES, node.data.color, (doc, color) => setShapeColor(doc, id, color)),
    iconField(iconOf(node), (doc, ref) => setShapeIcon(doc, id, ref)),
  ];
}

export const flowchartPanel: SidePanelSpec = {
  palette: [...FLOWCHART_SHAPES.map(figureItem), laneItem],
  properties: commonProperties(fieldsOf),
};
