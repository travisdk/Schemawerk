// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type EdgeLayout,
  type FontSpec,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
  type TextMeasurer,
} from '@schemawerk/core';
import {
  nodePosition,
  layoutWithLabels,
  routeEdges,
  routingOf,
  type EdgeAppearance,
  type RelationGeometry,
} from '@schemawerk/uml-common';
import {
  DEFAULT_SOURCE_CARDINALITY,
  DEFAULT_TARGET_CARDINALITY,
  ENTITY_NODE,
  IDENTIFYING,
  isCardinality,
  isRelationship,
  type Cardinality,
} from './constants';
import { attributesOf, type Attribute } from './entity';
import { formatIndex, indexesOf } from './indexes';

export const ENTITY_STYLE = {
  name: { size: 14, weight: 700 } satisfies FontSpec,
  attribute: { size: 13, weight: 400 } satisfies FontSpec,
  key: { size: 10, weight: 700 } satisfies FontSpec,
  type: { size: 12, weight: 400 } satisfies FontSpec,
  paddingX: 10,
  headerHeight: 34,
  row: 22,
  /** Indekslinjerne under attributterne. */
  indexRow: 20,
  index: { size: 11, weight: 400 } satisfies FontSpec,
  emptyBody: 12,
  /** Kolonnen med PK/FK foran navnet. */
  keyColumn: 42,
  gap: 16,
  minWidth: 160,
} as const;

/** Det nodekomponenten og SVG-eksporten skal bruge for en entitet. */
export interface EntityNodeData {
  readonly name: string;
  readonly attributes: readonly Attribute[];
  /** Indekserne som tekst (`UQ Navn (A, B) WHERE …`), vist under attributterne. */
  readonly indexes: readonly string[];
  /** Bredden af navnekolonnen (typer står til højre for den). */
  readonly nameColumn: number;
}

export function entityNodeData(layout: NodeLayout): EntityNodeData {
  return layout.data as unknown as EntityNodeData;
}

export function relationData(layout: EdgeLayout): RelationGeometry {
  return layout.data as unknown as RelationGeometry;
}

/** "PK", "FK" eller "PK FK" foran attributtens navn. */
export const keyBadge = (a: Attribute) =>
  [a.pk ? 'PK' : '', a.fk ? 'FK' : ''].filter(Boolean).join(' ');

/** Attributtens navn som vist (en valgfri attribut får "?"). */
export const shownName = (a: Attribute) => (a.nullable && !a.pk ? `${a.name}?` : a.name);

export function measureEntity(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; data: EntityNodeData } {
  const attributes = attributesOf(node);
  const names = attributes.map((a) => measure(shownName(a), ENTITY_STYLE.attribute));
  const types = attributes.map((a) => (a.type ? measure(a.type, ENTITY_STYLE.type) : 0));
  const nameColumn = Math.ceil(Math.max(0, ...names));
  const typeColumn = Math.ceil(Math.max(0, ...types));
  const body =
    ENTITY_STYLE.keyColumn + nameColumn + (typeColumn > 0 ? ENTITY_STYLE.gap + typeColumn : 0);
  const header = Math.ceil(measure(node.text || ' ', ENTITY_STYLE.name));
  const indexes = indexesOf(node).map(formatIndex);
  const indexWidth = Math.ceil(Math.max(0, ...indexes.map((i) => measure(i, ENTITY_STYLE.index))));
  const width = Math.max(
    ENTITY_STYLE.minWidth,
    Math.max(body, header, indexWidth) + 2 * ENTITY_STYLE.paddingX + 2,
  );
  const rows = attributes.length;
  const height =
    ENTITY_STYLE.headerHeight +
    (rows > 0 ? rows * ENTITY_STYLE.row + 8 : ENTITY_STYLE.emptyBody) +
    (indexes.length > 0 ? indexes.length * ENTITY_STYLE.indexRow + 8 : 0);
  return { width, height, data: { name: node.text, attributes, indexes, nameColumn } };
}

export function cardinalitiesOf(edge: DiagramEdge): { source: Cardinality; target: Cardinality } {
  return {
    source: isCardinality(edge.data.sourceCardinality)
      ? edge.data.sourceCardinality
      : DEFAULT_SOURCE_CARDINALITY,
    target: isCardinality(edge.data.targetCardinality)
      ? edge.data.targetCardinality
      : DEFAULT_TARGET_CARDINALITY,
  };
}

/** Hvordan en relation tegnes: linjen efter typen, enderne efter kardinaliteterne. */
export function relationAppearance(edge: DiagramEdge): EdgeAppearance | undefined {
  if (!isRelationship(edge.type)) return undefined;
  const { source, target } = cardinalitiesOf(edge);
  return {
    style: {
      line: edge.type === IDENTIFYING ? 'solid' : 'dashed',
      sourceEnd: source,
      targetEnd: target,
      labels: 'name',
    },
  };
}

/** ER-diagrammer placeres frit: positionen kommer fra dokumentet, størrelsen fra indholdet. */
export function layoutErDiagram(doc: DiagramDocument, options: LayoutOptions = {}): LayoutResult {
  const nodes = new Map<string, NodeLayout>();
  for (const node of doc.nodes) {
    if (node.type !== ENTITY_NODE) continue;
    const { width, height, data } = measureEntity(node, options.measureText);
    const { x, y } = nodePosition(node);
    nodes.set(node.id, {
      id: node.id,
      x,
      y,
      width,
      height,
      data: data as unknown as Record<string, unknown>,
    });
  }
  const edges = routeEdges(doc.edges, nodes, relationAppearance, routingOf(doc));
  return layoutWithLabels(nodes, edges, nodes, options.measureText);
}
