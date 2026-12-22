// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  type Command,
  type DiagramAction,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type EditorContext,
  composite,
  setEdgeData,
  setNodeData,
} from '@schemawerk/core';
import { fkChildEnd } from './cardinality';
import { attributeJson, attributesOf, type Attribute } from './entity';
import { NO_FOREIGN_KEY, resolveForeignKey } from './fk-resolve';
import { t } from './messages';
import { selectedRelation } from './selection';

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

const resolved = (doc: DiagramDocument, edge: DiagramEdge) => {
  const source = doc.nodes.find((n) => n.id === edge.source);
  const target = doc.nodes.find((n) => n.id === edge.target);
  return source && target ? resolveForeignKey(edge, source, target) : null;
};

/** Forælderens nøgle, som kolonnen peger på. */
const keyOf = (parent: DiagramNode) => attributesOf(parent).find((a) => a.pk)?.name ?? 'id';

/** Kolonnerne i børnetabellen, som relationen kan pege på: alle, undtagen dem der hører til en anden relation. */
const candidatesOf = (child: DiagramNode, edgeId: string): Attribute[] =>
  attributesOf(child).filter((a) => a.relation === null || a.relation === edgeId);

/** Overskriften i menuen viser den aktuelle kobling, fx «Order.customer_id → Customer.id». */
export function foreignKeyGroupLabel(ctx: EditorContext): string {
  const edge = selectedRelation(ctx);
  const ends = edge && endsOf(ctx.doc, edge);
  const fk = edge && resolved(ctx.doc, edge);
  if (!ends || !fk) return t('group.foreignKeyNone');
  const link = `${ends.child.text}.${fk.columns.join(', ')} → ${ends.parent.text}.${fk.references.join(', ')}`;
  return t('group.foreignKeyLinked', { link });
}

/**
 * Vælger relationens fremmednøgle: en kolonne i børnetabellen, eller `null` for ingen. Valget gemmes i filen
 * (kolonnens kobling, eller `data.foreignKey: 'none'`), så navnet ikke kobler igen.
 */
export function setForeignKey(
  doc: DiagramDocument,
  edgeId: string,
  column: string | null,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  const ends = edge && endsOf(doc, edge);
  if (!edge || !ends) return null;
  const key = keyOf(ends.parent);
  const before = attributesOf(ends.child);
  const attributes = before.map((a) => {
    if (a.name === column) return { ...a, fk: true, relation: edgeId, references: key };
    return a.relation === edgeId ? { ...a, relation: null, references: null } : a;
  });
  const wanted = column === null ? NO_FOREIGN_KEY : undefined;
  const unchanged = attributes.every((a, i) => a === before[i]) && edge.data.foreignKey === wanted;
  if (unchanged || (column !== null && !before.some((a) => a.name === column))) return null;
  const label = t('command.setForeignKey');
  return composite(label, [
    setNodeData(ends.child.id, 'attributes', attributes.map(attributeJson), label),
    setEdgeData(edgeId, 'foreignKey', wanted, label),
  ]);
}

/** Valgene i fremmednøgle-menuen for den markerede relation: kolonnerne i «mange»-tabellen og «Ingen». */
export function foreignKeyChoices(ctx: EditorContext): DiagramAction[] {
  const edge = selectedRelation(ctx);
  const ends = edge && endsOf(ctx.doc, edge);
  const common = {
    menu: 'element' as const,
    isEnabled: () => true,
    group: t('group.foreignKey'),
    groupLabel: foreignKeyGroupLabel,
  };
  if (!edge || !ends) {
    // Uden markeret relation står gruppen der stadig (grå), så værktøjslinjen ikke hopper.
    return [
      {
        ...common,
        id: 'foreign-key-none',
        label: t('action.noForeignKey'),
        isEnabled: () => false,
        run: () => null,
      },
    ];
  }
  const choose = (column: string | null) => (c: EditorContext) => {
    const command = setForeignKey(c.doc, edge.id, column);
    return command ? { command } : null;
  };
  const columns = candidatesOf(ends.child, edge.id).map((a): DiagramAction => ({
    ...common,
    id: `foreign-key-column-${a.name}`,
    label: a.name,
    checked: (c) => Boolean(resolved(c.doc, edge)?.columns.includes(a.name)),
    run: choose(a.name),
  }));
  const none: DiagramAction = {
    ...common,
    id: 'foreign-key-none',
    label: t('action.noForeignKey'),
    checked: (c) => !resolved(c.doc, edge),
    run: choose(null),
  };
  return [...columns, none];
}
