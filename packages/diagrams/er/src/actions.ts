// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext } from '@schemawerk/core';
import { autoPlacementAction, autoSizeAction } from '@schemawerk/diagram-common';
import { arrangeEffect } from './arrange';
import { addForeignKeys, setCardinality } from './relations';
import { CARDINALITIES, cardinalityLabel, type Cardinality } from './constants';
import { newEntityEffect, deleteEffect } from './keyboard';
import { cardinalitiesOf } from './layout';
import { t } from './messages';
import { selectedEntity, selectedRelation } from './selection';
import { resolveForeignKey } from './fk-resolve';
import { entityResizable } from './resize';

/** «Ved Customer» (den entitet kardinaliteten gælder for) eller gruppens generelle navn uden markering. */
function entityGroupLabel(ctx: EditorContext, end: 'source' | 'target'): string {
  const edge = selectedRelation(ctx);
  const id = edge && (end === 'source' ? edge.source : edge.target);
  const name = ctx.doc.nodes.find((n) => n.id === id)?.text;
  if (name) return t('group.at', { name });
  return t(end === 'source' ? 'group.sourceCardinality' : 'group.targetCardinality');
}

/** Valg af kardinalitet i den ene ende af den markerede relation (en til/fra-gruppe). */
function cardinalityActions(end: 'source' | 'target'): DiagramAction[] {
  return CARDINALITIES.map((c: Cardinality) => ({
    id: `cardinality-${end}-${c}`,
    label: cardinalityLabel(c),
    group: t(end === 'source' ? 'group.sourceCardinality' : 'group.targetCardinality'),
    groupLabel: (ctx: EditorContext) => entityGroupLabel(ctx, end),
    menu: 'element' as const,
    checked: (ctx: EditorContext) => {
      const edge = selectedRelation(ctx);
      return Boolean(edge && cardinalitiesOf(edge)[end] === c);
    },
    isEnabled: (ctx: EditorContext) => Boolean(selectedRelation(ctx)),
    run: (ctx: EditorContext) => {
      const edge = selectedRelation(ctx);
      const command = edge ? setCardinality(ctx.doc, edge.id, end, c) : null;
      return command ? { command } : null;
    },
  }));
}

/** Kan den markerede relation få fremmednøgler (har den ingen endnu)? */
function canAddForeignKeys(ctx: EditorContext): boolean {
  const edge = selectedRelation(ctx);
  const [from, to] = [edge?.source, edge?.target].map((id) =>
    ctx.doc.nodes.find((n) => n.id === id),
  );
  return Boolean(edge && from && to && !resolveForeignKey(edge, from, to));
}

export const erActions: readonly DiagramAction[] = [
  autoSizeAction(entityResizable),
  autoPlacementAction,
  {
    id: 'add-entity',
    menu: 'canvas',
    placeable: true,
    label: t('action.newEntity'),
    icon: 'square-plus',
    shortcut: 'Insert',
    isEnabled: () => true,
    run: newEntityEffect,
  },
  {
    id: 'add-foreign-key',
    menu: 'element',
    label: t('action.addForeignKey'),
    icon: 'key',
    isEnabled: canAddForeignKeys,
    run: (ctx) => {
      const edge = selectedRelation(ctx);
      const command = edge ? addForeignKeys(ctx.doc, edge.id) : null;
      return command ? { command } : null;
    },
  },
  ...cardinalityActions('source'),
  ...cardinalityActions('target'),
  {
    id: 'delete',
    label: t('action.delete'),
    icon: 'trash',
    shortcut: 'Delete',
    isEnabled: (ctx) => Boolean(selectedEntity(ctx) ?? selectedRelation(ctx)),
    run: deleteEffect,
  },
  {
    id: 'arrange',
    menu: 'canvas',
    label: t('action.arrange'),
    icon: 'layout',
    isEnabled: (ctx) => ctx.doc.nodes.length > 1,
    run: arrangeEffect,
  },
];
