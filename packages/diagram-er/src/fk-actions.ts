// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  type Command,
  type DiagramAction,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type EditorContext,
  setNodeData,
} from '@schemawerk/core';
import { attributeJson, attributesOf, type Attribute } from './entity';
import { t } from './messages';
import { selectedRelation } from './selection';
import { fkChildEnd } from './relations';

interface Ends {
  readonly child: DiagramNode;
  readonly parent: DiagramNode;
}

function endsOf(doc: DiagramDocument, edge: DiagramEdge): Ends | null {
  const childEnd = fkChildEnd(edge);
  const parentEnd = childEnd === 'source' ? 'target' : 'source';
  const child = doc.nodes.find((n) => n.id === edge[childEnd]);
  const parent = doc.nodes.find((n) => n.id === edge[parentEnd]);
  return child && parent ? { child, parent } : null;
}

/** Forælderens nøgle, som kolonnen peger på. */
const keyOf = (parent: DiagramNode) => attributesOf(parent).find((a) => a.pk)?.name ?? 'id';

/** Kolonner i børnetabellen, der kan være fremmednøgle for relationen (ikke primærnøgler eller andres). */
function candidatesOf(child: DiagramNode, edgeId: string): Attribute[] {
  return attributesOf(child).filter((a) => !a.pk && (a.relation === null || a.relation === edgeId));
}

/** Overskriften i menuen viser den aktuelle kobling, fx «orders.customer_id → customer.id». */
export function foreignKeyGroupLabel(ctx: EditorContext): string {
  const edge = selectedRelation(ctx);
  const ends = edge && endsOf(ctx.doc, edge);
  const column = ends && attributesOf(ends.child).find((a) => a.relation === edge?.id);
  if (!edge || !ends || !column) return t('group.foreignKeyNone');
  const link = `${ends.child.text}.${column.name} → ${ends.parent.text}.${column.references ?? keyOf(ends.parent)}`;
  return t('group.foreignKeyLinked', { link });
}

/** Flytter fremmednøglen til den næste kolonne i børnetabellen; den gamle afkobles. */
export function moveForeignKey(doc: DiagramDocument, edgeId: string): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  const ends = edge && endsOf(doc, edge);
  if (!edge || !ends) return null;
  const candidates = candidatesOf(ends.child, edgeId);
  const current = candidates.findIndex((a) => a.relation === edgeId);
  const next = candidates[(current + 1) % candidates.length];
  if (!next || next.name === candidates[current]?.name) return null;
  const key = keyOf(ends.parent);
  const attributes = attributesOf(ends.child).map((a) => {
    if (a.name === next.name) return { ...a, fk: true, relation: edgeId, references: key };
    if (a.relation === edgeId) return { ...a, fk: false, relation: null, references: null };
    return a;
  });
  return setNodeData(
    ends.child.id,
    'attributes',
    attributes.map(attributeJson),
    t('command.moveForeignKey'),
  );
}

export const foreignKeyActions: DiagramAction[] = [
  {
    id: 'foreign-key-move',
    label: t('action.moveForeignKey'),
    group: t('group.foreignKey'),
    groupLabel: foreignKeyGroupLabel,
    menu: 'element',
    isEnabled: (ctx) => {
      const edge = selectedRelation(ctx);
      const ends = edge && endsOf(ctx.doc, edge);
      return Boolean(ends && candidatesOf(ends.child, edge.id).length > 1);
    },
    run: (ctx) => {
      const edge = selectedRelation(ctx);
      const command = edge ? moveForeignKey(ctx.doc, edge.id) : null;
      return command ? { command } : null;
    },
  },
];
