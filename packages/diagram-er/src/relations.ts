// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  type DiagramEdge,
  composite,
  setEdgeData,
  setEdgeType,
  setNodeData,
  type Command,
  type DiagramDocument,
} from '@schemawerk/core';
import { connectNodes } from '@schemawerk/uml-common';
import {
  NEW_SOURCE_CARDINALITY,
  NEW_TARGET_CARDINALITY,
  ENTITY_NODE,
  isRelationship,
  type Cardinality,
} from './constants';
import { attributeJson, attributesOf, emptyAttribute } from './entity';
import { guessForeignKey } from './fk-guess';
import { cardinalitiesOf } from './layout';
import { t } from './messages';

/** Kommandoer for relationer: forbind, kardinalitet, type, tekst og fremmednøgler. */

export interface ConnectOptions {
  readonly id?: string;
  readonly sourceCardinality?: Cardinality;
  readonly targetCardinality?: Cardinality;
  readonly label?: string;
}

/** Forbinder to entiteter (også en entitet med sig selv) med en relation. */
export function connectEntities(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  kind: string,
  options: ConnectOptions = {},
): { command: Command; edgeId: string } | null {
  if (!isRelationship(kind)) return null;
  const isEntity = (id: string) => doc.nodes.some((n) => n.id === id && n.type === ENTITY_NODE);
  if (!isEntity(sourceId) || !isEntity(targetId)) return null;
  const made = connectNodes(
    doc,
    {
      ...(options.id ? { id: options.id } : {}),
      type: kind,
      source: sourceId,
      target: targetId,
      data: {
        sourceCardinality: options.sourceCardinality ?? NEW_SOURCE_CARDINALITY,
        targetCardinality: options.targetCardinality ?? NEW_TARGET_CARDINALITY,
        ...(options.label ? { label: options.label } : {}),
      },
    },
    { allowSelf: true, allowDuplicate: true },
  );
  if (!made) return null;
  const link = linkForeignKey(made.command.apply(doc).doc, made.edgeId);
  if (!link) return made;
  return { edgeId: made.edgeId, command: composite(made.command.label, [made.command, link]) };
}

/**
 * Kobler børnetabellens kolonne (fx `customer_id`) til relationen, hvis navnet svarer til forælderen.
 * Gør intet, hvis der ingen passende kolonne er, eller den allerede er koblet.
 */
export function linkForeignKey(doc: DiagramDocument, edgeId: string): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  const childEnd = fkChildEnd(edge);
  const child = doc.nodes.find((n) => n.id === edge[childEnd]);
  const parent = doc.nodes.find((n) => n.id === edge[childEnd === 'source' ? 'target' : 'source']);
  if (!child || !parent) return null;
  const guess = guessForeignKey(child, parent, edgeId);
  if (!guess) return null;
  const attributes = attributesOf(child).map((a) => {
    const index = guess.columns.indexOf(a.name);
    if (index < 0 || a.relation === edgeId) return a;
    return { ...a, fk: true, relation: edgeId, references: guess.references[index] ?? null };
  });
  if (attributes.every((a, i) => a === attributesOf(child)[i])) return null;
  return setNodeData(
    child.id,
    'attributes',
    attributes.map(attributeJson),
    t('command.linkForeignKey'),
  );
}

/** Kardinaliteten i den ene ende af en relation. */
export function setCardinality(
  doc: DiagramDocument,
  edgeId: string,
  end: 'source' | 'target',
  value: Cardinality,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId && isRelationship(e.type));
  const key = end === 'source' ? 'sourceCardinality' : 'targetCardinality';
  if (!edge || edge.data[key] === value) return null;
  return setEdgeData(edgeId, key, value, t('command.cardinality'));
}

/** Skifter mellem identificerende og ikke-identificerende. */
export function setRelationKind(
  doc: DiagramDocument,
  edgeId: string,
  kind: string,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge || edge.type === kind || !isRelationship(kind)) return null;
  return setEdgeType(edgeId, kind, t('command.relationKind'));
}

export function setRelationLabel(
  doc: DiagramDocument,
  edgeId: string,
  text: string,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  const label = text.trim();
  const current = typeof edge?.data.label === 'string' ? edge.data.label : '';
  if (!edge || label === current) return null;
  return setEdgeData(edgeId, 'label', label || undefined, t('command.editRelation'));
}

/**
 * Tilføjer fremmednøgler for relationen i kildens entitet: én pr.
 * primærnøgle i målet, navngivet `<mål>_<nøgle>` og knyttet til relationen.
 */
/** Den ende der har fremmednøglen: den der er markeret «mange» (ellers startenden). */
export function fkChildEnd(edge: DiagramEdge): 'source' | 'target' {
  const many = (c: Cardinality) => c === 'zero-or-more' || c === 'one-or-more';
  const { source, target } = cardinalitiesOf(edge);
  return many(target) && !many(source) ? 'target' : 'source';
}

export function addForeignKeys(doc: DiagramDocument, edgeId: string): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId && isRelationship(e.type));
  if (!edge) return null;
  const childEnd = fkChildEnd(edge);
  const parentEnd = childEnd === 'source' ? 'target' : 'source';
  const child = doc.nodes.find((n) => n.id === edge[childEnd]);
  const parent = doc.nodes.find((n) => n.id === edge[parentEnd]);
  if (!child || !parent) return null;
  const existing = attributesOf(child);
  if (existing.some((a) => a.relation === edgeId)) return null;
  const keys = attributesOf(parent).filter((a) => a.pk);
  const base = parent.text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const added = (keys.length > 0 ? keys : [{ name: 'id', type: '' }]).map((key) => {
    let name = `${base || 'ref'}_${key.name}`;
    for (let i = 2; existing.some((a) => a.name === name); i++) name = `${base}_${key.name}_${i}`;
    return {
      ...emptyAttribute(name, key.type),
      fk: true,
      nullable: cardinalitiesOf(edge)[parentEnd] === 'zero-or-one',
      relation: edgeId,
      references: key.name,
    };
  });
  return setNodeData(
    child.id,
    'attributes',
    [...existing, ...added].map(attributeJson),
    t('command.addForeignKey'),
  );
}
