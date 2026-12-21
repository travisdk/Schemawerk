// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  Command,
  DiagramAction,
  DiagramDocument,
  EditorContext,
  EditorEffect,
  Rect,
} from '@schemawerk/core';
import { SHAPE_IDS, shapeLabel, type ShapeId } from '@schemawerk/shapes';
import { align, distribute, equalize, type Alignment, type Axis, type Equalize } from './align';
import { clearAppearance, copiedAppearance, copyAppearance, pasteAppearance } from './appearance';
import { setShapeKind } from './commands';
import {
  addIconEffect,
  addLineEffect,
  addShapeEffect,
  pickIconEffect,
  removeEffect,
  selectedOf,
} from './effects';
import { group, setLocked, ungroup } from './groups';
import { t, type MessageKey } from './messages';
import { reorder, type OrderMove } from './order';
import { isIcon, isLocked, isShape, isVisible, nodeById } from './model';

const effect = (command: Command | null): EditorEffect | null => (command ? { command } : null);

/** De markerede noder (ikke linjer), de er brugeren ser. */
const nodesOf = (ctx: EditorContext) =>
  selectedOf(ctx).flatMap((id) => {
    const node = nodeById(ctx.doc, id);
    return node && isVisible(node) ? [node] : [];
  });

/** Rammerne til justering og fordeling: kun elementer der ikke er låst. */
function framesOf(ctx: EditorContext): Map<string, Rect> {
  const frames = new Map<string, Rect>();
  for (const node of nodesOf(ctx)) {
    const laid = ctx.layout.nodes.get(node.id);
    if (laid && !isLocked(node))
      frames.set(node.id, { x: laid.x, y: laid.y, width: laid.width, height: laid.height });
  }
  return frames;
}

const make = (
  id: string,
  group: string,
  shortcut: string | undefined,
  enabled: (ctx: EditorContext) => boolean,
  run: (ctx: EditorContext) => EditorEffect | null,
  extra: Partial<DiagramAction> = {},
): DiagramAction => ({
  id,
  label: t(`action.${id}` as MessageKey),
  group: t(`group.${group}` as MessageKey),
  menu: 'element',
  ...(shortcut ? { shortcut } : {}),
  isEnabled: enabled,
  run,
  ...extra,
});

const aligned = (how: Alignment) =>
  make(
    `align-${how}`,
    'align',
    undefined,
    (c) => framesOf(c).size > 1,
    (c) => effect(align(framesOf(c), how)),
  );
const distributed = (axis: Axis) =>
  make(
    `distribute-${axis}`,
    'align',
    undefined,
    (c) => framesOf(c).size > 2,
    (c) => effect(distribute(framesOf(c), axis)),
  );
const equalized = (what: Equalize) =>
  make(
    `equal-${what}`,
    'align',
    undefined,
    (c) => framesOf(c).size > 1,
    (c) => effect(equalize(framesOf(c), what)),
  );
const ordered = (move: OrderMove, shortcut: string) =>
  make(
    `order-${move}`,
    'order',
    shortcut,
    (c) => nodesOf(c).length > 0,
    (c) => effect(reorder(c.doc, selectedOf(c), move)),
  );

const locked = (ctx: EditorContext) => nodesOf(ctx).some(isLocked);

export const SHAPES: readonly ShapeId[] = SHAPE_IDS;

const addActions = SHAPES.map((shape): DiagramAction => ({
  id: `add-${shape}`,
  label: shapeLabel(shape),
  group: t('group.shapes'),
  menu: 'canvas',
  toolbar: false,
  placeable: true,
  ...(shape === 'rectangle'
    ? { shortcut: 'Insert' }
    : shape === 'text'
      ? { shortcut: 'Alt+T' }
      : {}),
  isEnabled: () => true,
  run: (ctx) => addShapeEffect(ctx, shape),
}));

const changeShape = SHAPES.map((shape): DiagramAction => ({
  id: `shape-${shape}`,
  label: shapeLabel(shape),
  group: t('group.changeShape'),
  menu: 'element',
  toolbar: false,
  checked: (ctx) => {
    const node = ctx.selection ? nodeById(ctx.doc, ctx.selection) : undefined;
    return Boolean(node && isShape(node) && node.data.shape === shape);
  },
  isEnabled: (ctx) =>
    Boolean(
      ctx.selection &&
      nodeById(ctx.doc, ctx.selection) &&
      isShape(nodeById(ctx.doc, ctx.selection) as never),
    ),
  run: (ctx) => effect(ctx.selection ? setShapeKind(ctx.doc, ctx.selection, shape) : null),
}));

export const freeformActions: readonly DiagramAction[] = [
  ...addActions,
  {
    id: 'add-icon',
    label: t('action.add-icon'),
    group: t('group.shapes'),
    menu: 'canvas',
    placeable: true,
    isEnabled: () => true,
    run: (ctx) => addIconEffect(ctx),
  },
  {
    id: 'add-line',
    label: t('action.add-line'),
    group: t('group.shapes'),
    menu: 'canvas',
    placeable: true,
    isEnabled: () => true,
    run: (ctx) => addLineEffect(ctx),
  },
  ...changeShape,
  make(
    'pick-icon',
    'shapes',
    'Alt+I',
    (c) => {
      const node = c.selection ? nodeById(c.doc, c.selection) : undefined;
      return Boolean(node && (isShape(node) || isIcon(node)));
    },
    pickIconEffect,
    { icon: 'smile' },
  ),
  make(
    'copy-appearance',
    'appearance',
    'Ctrl+Alt+C',
    (c) => selectedOf(c).length > 0,
    (c) => {
      const item =
        nodeById(c.doc, selectedOf(c)[0] ?? '') ??
        c.doc.edges.find((e) => e.id === selectedOf(c)[0]);
      if (item) copyAppearance(item);
      return null;
    },
  ),
  make(
    'paste-appearance',
    'appearance',
    'Ctrl+Alt+V',
    (c) => copiedAppearance() !== null && selectedOf(c).length > 0,
    (c) => effect(pasteAppearance(c.doc, selectedOf(c))),
  ),
  make(
    'clear-appearance',
    'appearance',
    undefined,
    (c) => selectedOf(c).length > 0,
    (c) => effect(clearAppearance(c.doc, selectedOf(c))),
  ),
  ordered('front', 'Ctrl+Shift+]'),
  ordered('forward', 'Ctrl+]'),
  ordered('backward', 'Ctrl+['),
  ordered('back', 'Ctrl+Shift+['),
  make(
    'group',
    'order',
    'Ctrl+G',
    (c) => nodesOf(c).length > 1,
    (c) => effect(group(c.doc, selectedOf(c))),
  ),
  make(
    'ungroup',
    'order',
    'Ctrl+Shift+G',
    (c) => nodesOf(c).some((n) => typeof n.data.group === 'string'),
    (c) => effect(ungroup(c.doc, selectedOf(c))),
  ),
  make(
    'lock',
    'order',
    'Ctrl+L',
    (c) => nodesOf(c).some((n) => !isLocked(n)),
    (c) => effect(setLocked(c.doc, selectedOf(c), true)),
  ),
  make('unlock', 'order', 'Ctrl+Shift+L', locked, (c) =>
    effect(setLocked(c.doc, selectedOf(c), false)),
  ),
  aligned('left'),
  aligned('center'),
  aligned('right'),
  aligned('top'),
  aligned('middle'),
  aligned('bottom'),
  distributed('horizontal'),
  distributed('vertical'),
  equalized('width'),
  equalized('height'),
  equalized('size'),
  make('delete', 'edit', 'Delete', (c) => selectedOf(c).length > 0, removeEffect, {
    icon: 'trash',
  }),
];

export const nodesAvailable = (doc: DiagramDocument) => doc.nodes.some(isVisible);
