// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext, EditorEffect, Point } from '@schemawerk/core';
import { moveNodes, placementPoint, autoSizeAction } from '@schemawerk/diagram-common';
import { arrangeArchitecture } from './arrange';
import { addElement, deleteArchElement, insideZone, type AddOptions, freeAt } from './commands';
import { COMPONENT_NODE, JUNCTION_NODE, PERSON_NODE, ZONE_NODE } from './constants';
import { measureComponent } from './measure';
import { t } from './messages';
import { isZone, zoneOf } from './model';
import { architectureResizable } from './resize';
import { ZONE_STYLE, elementRects } from './zones';

export const selectedNode = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.nodes.find((n) => n.id === ctx.selection) : undefined;

/** Hvor et nyt element skal hen: i den valgte zone, ved siden af markeringen eller midt i udsnittet. */
function spotFor(ctx: EditorContext, type: string): { at: Point; zone: string | null } {
  const node = selectedNode(ctx);
  if (isZone(node) && node) return { at: insideZone(ctx.doc, node.id), zone: node.id };
  const rect = node ? elementRects(ctx.doc).get(node.id) : undefined;
  if (rect && node) return { at: { x: rect.x + rect.width + 80, y: rect.y }, zone: zoneOf(node) };
  const size = measureComponent({ id: '?', type, text: t('default.component'), data: {} });
  return { at: placementPoint(ctx, size), zone: null };
}

function fresh(command: EditorEffect['command'], nodeId: string): EditorEffect {
  return { ...(command ? { command } : {}), select: nodeId, edit: { nodeId, fresh: true } };
}

/** Opretter et element (og åbner navnet til redigering). */
export function newElementEffect(
  ctx: EditorContext,
  type: string,
  extra: Partial<AddOptions> = {},
): EditorEffect {
  const spot = spotFor(ctx, type);
  const { command, nodeId } = addElement(ctx.doc, type, { ...spot, ...extra });
  if (type === JUNCTION_NODE) return { command, select: nodeId };
  return fresh(command, nodeId);
}

export function newZoneEffect(ctx: EditorContext): EditorEffect {
  const node = selectedNode(ctx);
  const inside = isZone(node) && node ? node.id : null;
  const size = { width: ZONE_STYLE.emptyWidth, height: ZONE_STYLE.emptyHeight };
  const wanted = inside ? insideZone(ctx.doc, inside) : placementPoint(ctx, size);
  const at = freeAt(ctx.doc, wanted, size, inside);
  const { command, nodeId } = addElement(ctx.doc, ZONE_NODE, { at, exact: true, zone: inside });
  return fresh(command, nodeId);
}

export function removeEffect(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteArchElement(ctx.doc, ctx.selection);
  return command ? { command, select: null } : null;
}

const takesIcon = (ctx: EditorContext) => {
  const type = selectedNode(ctx)?.type;
  return type === COMPONENT_NODE || type === PERSON_NODE;
};

export const pickIconEffect = (ctx: EditorContext): EditorEffect | null =>
  takesIcon(ctx) && ctx.selection ? { pickIcon: ctx.selection } : null;

const creation = (
  id: string,
  label: string,
  icon: string,
  run: (ctx: EditorContext) => EditorEffect,
): DiagramAction => ({
  id,
  label,
  icon,
  menu: 'canvas',
  placeable: true,
  isEnabled: () => true,
  run,
});

export const architectureActions: readonly DiagramAction[] = [
  autoSizeAction(architectureResizable),
  creation('add-component', t('action.newComponent'), 'plus', (ctx) =>
    newElementEffect(ctx, COMPONENT_NODE),
  ),
  creation('add-person', t('action.newPerson'), 'user-plus', (ctx) =>
    newElementEffect(ctx, PERSON_NODE),
  ),
  creation('add-zone', t('action.newZone'), 'frame', newZoneEffect),
  creation('add-junction', t('action.newJunction'), 'circle-dot', (ctx) =>
    newElementEffect(ctx, JUNCTION_NODE),
  ),
  {
    id: 'new-with-icon',
    menu: 'canvas',
    label: t('action.newWithIcon'),
    icon: 'smile-plus',
    isEnabled: () => true,
    run: (ctx) => {
      const spot = spotFor(ctx, COMPONENT_NODE);
      const { command, nodeId } = addElement(ctx.doc, COMPONENT_NODE, spot);
      return { command, select: nodeId, pickIcon: nodeId };
    },
  },
  {
    id: 'pick-icon',
    menu: 'element',
    label: t('action.pickIcon'),
    icon: 'smile-plus',
    shortcut: 'Alt+I',
    isEnabled: takesIcon,
    run: pickIconEffect,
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
      const command = moveNodes(ctx.doc, arrangeArchitecture(ctx.doc));
      return command ? { command } : null;
    },
  },
];
