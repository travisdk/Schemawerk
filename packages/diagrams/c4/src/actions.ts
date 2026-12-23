// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext, EditorEffect, Point } from '@schemawerk/core';
import { placementPoint } from '@schemawerk/diagram-common';
import { arrangeCommand } from './arrange';
import {
  addElement,
  deleteC4Element,
  setElementExternal,
  setElementShape,
  freeAt,
} from './commands';
import { isDerivedId } from './derived';
import { derivedSources } from './derived-sources';
import { BOUNDARY, SHAPES, PERSON, SYSTEM, CONTAINER, COMPONENT, BOUNDARY_SIZE } from './constants';
import { isLegendOn, setLegend } from './legend';
import { t } from './messages';
import { canOpen, isBoundary, isElement, isExternal, ownerOf, shapeOf } from './model';
import { boundaryKindAt, defaultTypeAt, levelKindOf, typesAt, type LevelKind } from './rules';
import { measureBox } from './measure';

export const selectedNode = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.nodes.find((n) => n.id === ctx.selection) : undefined;

const kindOf = (ctx: EditorContext): LevelKind => levelKindOf(ctx.doc, ctx.scope ?? null);

/** Hvor et nyt element skal hen: i den valgte grænse, ved siden af markeringen eller midt i udsnittet. */
function spotFor(ctx: EditorContext, type: string): { at: Point; zone?: string } {
  const node = selectedNode(ctx);
  const rect = node ? ctx.layout.nodes.get(node.id) : undefined;
  if (isBoundary(node) && node && rect)
    return { at: { x: rect.x + 24, y: rect.y + 56 }, zone: node.id };
  if (node && rect) return { at: { x: rect.x + rect.width + 80, y: rect.y } };
  const size = measureBox({ id: '?', type, text: '', data: {} });
  return { at: placementPoint(ctx, size) };
}

/** Opretter et element på det viste niveau og åbner navnet til redigering. */
export function newElementEffect(ctx: EditorContext, type: string): EditorEffect {
  const spot = spotFor(ctx, type);
  const { command, nodeId } = addElement(ctx.doc, type, {
    ...spot,
    scope: ctx.scope ?? null,
  });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function newBoundaryEffect(ctx: EditorContext): EditorEffect {
  const wanted = spotFor(ctx, BOUNDARY).at;
  const at = freeAt(ctx.doc, { at: wanted, scope: ctx.scope ?? null }, BOUNDARY_SIZE);
  const { command, nodeId } = addElement(ctx.doc, BOUNDARY, {
    at,
    exact: true,
    scope: ctx.scope ?? null,
    boundaryKind: boundaryKindAt(kindOf(ctx)),
  });
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

/** En afledt relation kan ikke slettes; beskeden siger, hvor de rigtige relationer ligger. */
function derivedNotice(ctx: EditorContext, id: string): EditorEffect {
  const levels = derivedSources(ctx.doc, ctx.scope ?? null, id).map((s) => s.level);
  return { notice: t('derived.cannotDelete', { levels: [...new Set(levels)].join(', ') }) };
}

export function removeEffect(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  if (isDerivedId(ctx.selection)) return derivedNotice(ctx, ctx.selection);
  const command = deleteC4Element(ctx.doc, ctx.selection);
  return command ? { command, select: null } : null;
}

const takesIcon = (ctx: EditorContext) => {
  const node = selectedNode(ctx);
  return isElement(node) || isBoundary(node);
};

export const pickIconEffect = (ctx: EditorContext): EditorEffect | null =>
  takesIcon(ctx) && ctx.selection ? { pickIcon: ctx.selection } : null;

export function openLevel(ctx: EditorContext): EditorEffect | null {
  const node = selectedNode(ctx);
  return canOpen(node) && node ? { scope: node.id, select: null } : null;
}

/** Et niveau op; det element man kom fra, er markeret. */
export function upLevel(ctx: EditorContext): EditorEffect | null {
  const scope = ctx.scope ?? null;
  if (scope === null) return null;
  const node = ctx.doc.nodes.find((n) => n.id === scope);
  return { scope: node ? ownerOf(node) : null, select: scope };
}

/** Grunden til at en type ikke kan oprettes her; personer og systemer kan altid oprettes. */
const notHere = (types: readonly string[], type: string) => {
  if (types.includes(type)) return undefined;
  if (type === COMPONENT) return t('level.onlyComponents');
  return t('level.onlyContainers');
};

/** Oprettelse: kun hvis typen hører til niveauet (de andre er grå med en forklaring). */
const creation = (
  id: string,
  label: string,
  icon: string,
  type: string,
  run: (ctx: EditorContext) => EditorEffect,
  shortcut?: string,
): DiagramAction => ({
  id,
  label,
  icon,
  menu: 'canvas',
  placeable: true,
  group: t('action.add'),
  ...(shortcut ? { shortcut } : {}),
  // En grænse hører til alle niveauer (enterprise, system eller container), så den er altid tilladt.
  isEnabled: (ctx) => type === BOUNDARY || typesAt(kindOf(ctx)).includes(type),
  disabledReason: (ctx) => notHere(typesAt(kindOf(ctx)), type),
  run,
});

const shapeAction = (shape: (typeof SHAPES)[number]): DiagramAction => ({
  id: `shape-${shape}`,
  label: t(`shape.${shape}`),
  group: t('action.shape'),
  menu: 'element',
  checked: (ctx) => {
    const node = selectedNode(ctx);
    return node?.type === CONTAINER && shapeOf(node) === shape;
  },
  isEnabled: (ctx) => selectedNode(ctx)?.type === CONTAINER,
  run: (ctx) => {
    const command = ctx.selection ? setElementShape(ctx.doc, ctx.selection, shape) : null;
    return command ? { command } : null;
  },
});

export const c4Actions: readonly DiagramAction[] = [
  creation('add-person', t('action.newPerson'), 'user-plus', PERSON, (c) =>
    newElementEffect(c, PERSON),
  ),
  creation('add-system', t('action.newSystem'), 'box', SYSTEM, (c) => newElementEffect(c, SYSTEM)),
  creation('add-container', t('action.newContainer'), 'plus', CONTAINER, (c) =>
    newElementEffect(c, CONTAINER),
  ),
  creation('add-component', t('action.newComponent'), 'puzzle', COMPONENT, (c) =>
    newElementEffect(c, COMPONENT),
  ),
  creation('add-boundary', t('action.newBoundary'), 'frame', BOUNDARY, newBoundaryEffect),
  {
    id: 'new-with-icon',
    menu: 'canvas',
    label: t('action.newWithIcon'),
    icon: 'smile-plus',
    isEnabled: () => true,
    run: (ctx) => {
      const type = defaultTypeAt(kindOf(ctx));
      const spot = spotFor(ctx, type);
      const { command, nodeId } = addElement(ctx.doc, type, { ...spot, scope: ctx.scope ?? null });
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
    id: 'external',
    menu: 'element',
    label: t('action.external'),
    icon: 'globe',
    checked: (ctx) => isExternal(selectedNode(ctx)),
    isEnabled: (ctx) => isElement(selectedNode(ctx)),
    run: (ctx) => {
      const node = selectedNode(ctx);
      const command = node ? setElementExternal(ctx.doc, node.id, !isExternal(node)) : null;
      return command ? { command } : null;
    },
  },
  ...SHAPES.map(shapeAction),
  {
    id: 'legend',
    menu: 'canvas',
    label: t('action.legend'),
    icon: 'list',
    checked: (ctx) => isLegendOn(ctx.doc),
    isEnabled: () => true,
    run: (ctx) => {
      const command = setLegend(ctx.doc, !isLegendOn(ctx.doc));
      return command ? { command } : null;
    },
  },
  {
    id: 'open-level',
    label: t('key.levelDown'),
    icon: 'arrow-down',
    shortcut: 'Ctrl+↓',
    menu: 'element',
    isEnabled: (ctx) => canOpen(selectedNode(ctx)),
    run: openLevel,
  },
  {
    id: 'up-level',
    label: t('key.levelUp'),
    icon: 'arrow-up',
    shortcut: 'Ctrl+↑',
    menu: 'both',
    isEnabled: (ctx) => Boolean(ctx.scope),
    run: upLevel,
  },
  {
    id: 'delete',
    label: t('action.delete'),
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) =>
      Boolean(
        ctx.selection &&
        (isDerivedId(ctx.selection) ||
          (selectedNode(ctx) ?? ctx.doc.edges.some((e) => e.id === ctx.selection))),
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
      const command = arrangeCommand(ctx.doc, ctx.scope ?? null);
      return command ? { command } : null;
    },
  },
];
