// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Sidepanelet: elementerne og grænserne på paletten (styret af niveauet) og egenskaberne for det markerede.
import {
  commonProperties,
  type EditorContext,
  type EditorEffect,
  type PaletteItem,
  type Point,
  type SidePanelSpec,
} from '@schemawerk/core';
import { findFreeSpot, paletteSpot } from '@schemawerk/diagram-common';
import { addElement } from './commands';
import {
  BOUNDARY,
  BOUNDARY_KINDS,
  CONTAINER,
  COMPONENT,
  PERSON,
  SYSTEM,
  type BoundaryKind,
} from './constants';
import { measureBox } from './measure';
import { t, type MessageKey } from './messages';
import { boundaryAtPoint } from './move';
import { c4FieldsOf } from './panel-fields';
import { boundaryKindAt, levelKindOf, typesAt } from './rules';

const kindOf = (ctx: EditorContext) => levelKindOf(ctx.doc, ctx.scope ?? null);

const BOUNDARY_SIZE = { width: 240, height: 160 };

/** Nyt element i grænsen under punktet; uden punkt på en ledig plads midt i udsnittet. */
function addAt(
  ctx: EditorContext,
  type: string,
  at?: Point,
  boundaryKind?: BoundaryKind,
): EditorEffect {
  const size =
    type === BOUNDARY ? BOUNDARY_SIZE : measureBox({ id: '?', type, text: '', data: {} });
  const wanted = paletteSpot(ctx, size, at);
  const occupied = [...ctx.layout.nodes.values()].filter((n) => !n.virtual && !n.passThrough);
  const zone = at ? boundaryAtPoint(ctx, at) : null;
  const added = addElement(ctx.doc, type, {
    at: at || type === BOUNDARY ? wanted : findFreeSpot(occupied, wanted, size),
    exact: true,
    scope: ctx.scope ?? null,
    ...(zone ? { zone } : {}),
    ...(boundaryKind ? { boundaryKind } : {}),
  });
  return { command: added.command, select: added.nodeId };
}

/** Hvorfor elementet ikke må oprettes på det viste niveau (samme forklaringer som i menuen). */
function notHere(ctx: EditorContext, type: string): string | undefined {
  if (typesAt(kindOf(ctx)).includes(type)) return undefined;
  return t(type === COMPONENT ? 'level.onlyComponents' : 'level.onlyContainers');
}

const element = (type: string, label: MessageKey, icon: string): PaletteItem => ({
  id: type,
  label: t(label),
  preview: { kind: 'icon', icon },
  add: (ctx, at) => addAt(ctx, type, at),
  disabledReason: (ctx) => notHere(ctx, type),
});

const REASONS: Readonly<Record<BoundaryKind, MessageKey>> = {
  enterprise: 'level.boundaryEnterprise',
  system: 'level.boundarySystem',
  container: 'level.boundaryContainer',
};

const boundary = (kind: BoundaryKind): PaletteItem => ({
  id: `boundary-${kind}`,
  label: t(`boundary.${kind}`),
  preview: { kind: 'icon', icon: 'lucide:square-dashed' },
  add: (ctx, at) => addAt(ctx, BOUNDARY, at, kind),
  disabledReason: (ctx) => (boundaryKindAt(kindOf(ctx)) === kind ? undefined : t(REASONS[kind])),
});

export const c4Panel: SidePanelSpec = {
  showLabels: true,
  palette: [
    element(PERSON, 'type.person', 'lucide:user'),
    element(SYSTEM, 'type.system', 'lucide:box'),
    element(CONTAINER, 'type.container', 'lucide:container'),
    element(COMPONENT, 'type.component', 'lucide:puzzle'),
    ...BOUNDARY_KINDS.map(boundary),
  ],
  properties: commonProperties(c4FieldsOf),
};
