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
  forcedSide,
  nodePosition,
  layoutWithLabels,
  routeEdges,
  routingOf,
  type EdgeAppearance,
  type Outline,
  type RelationGeometry,
  grown,
} from '@schemawerk/diagram-common';
import { ENTITY_NODE, IDENTIFYING, isRelationship } from './constants';
import { cardinalitiesOf } from './cardinality';
import { attributesOf, type Attribute } from './entity';
import { rowIndexFor } from './fk-resolve';
import { erSides } from './sides';
import { formatIndex, indexesOf } from './indexes';

export const ENTITY_STYLE = {
  name: { size: 14, weight: 700 } satisfies FontSpec,
  attribute: { size: 13, weight: 400 } satisfies FontSpec,
  key: { size: 10, weight: 700 } satisfies FontSpec,
  type: { size: 12, weight: 400 } satisfies FontSpec,
  paddingX: 10,
  headerHeight: 34,
  /** Entitetens kant, og luften mellem overskriften og første række; nodekomponenten bruger de samme mål. */
  border: 1.2,
  bodyPadding: 4,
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
  const { width } = grown(node, {
    width: Math.max(
      ENTITY_STYLE.minWidth,
      Math.max(body, header, indexWidth) + 2 * ENTITY_STYLE.paddingX + 2,
    ),
    height: 0,
  });
  const rows = attributes.length;
  const height =
    ENTITY_STYLE.headerHeight +
    (rows > 0 ? rows * ENTITY_STYLE.row + 2 * ENTITY_STYLE.bodyPadding : ENTITY_STYLE.emptyBody) +
    (indexes.length > 0 ? indexes.length * ENTITY_STYLE.indexRow + 8 : 0);
  return { width, height, data: { name: node.text, attributes, indexes, nameColumn } };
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
export { cardinalitiesOf };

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
  const rows = new Map<string, Outline>();
  const routing = routingOf(doc);
  // Linjen går ud fra rækken i begge ender: fremmednøglens og den primærnøgle den peger på.
  const ends = doc.edges.map((edge) => {
    if (edge.source === edge.target) return edge;
    return {
      ...edge,
      source: endId(edge, 'source', nodes, rows, doc),
      target: endId(edge, 'target', nodes, rows, doc),
    };
  });
  const edges = routeEdges(
    ends,
    new Map<string, Outline>([...nodes, ...rows]),
    relationAppearance,
    routing,
  );
  const ownEnds = new Map(doc.edges.map((e) => [e.id, e]));
  // Rækkens id var kun til linjeføringen: kanten hører til entiteterne, ellers tegner editoren den ikke.
  const restored = new Map(
    [...edges].map(([id, laid]) => {
      const own = ownEnds.get(id);
      return [id, own ? { ...laid, source: own.source, target: own.target } : laid];
    }),
  );
  return layoutWithLabels(nodes, restored, nodes, options.measureText);
}

/**
 * Id'et linjen går ud fra i en ende: rækken for fremmednøglen eller den nøgle den peger på, ellers selve entiteten. Rækken får sit eget omrids under et syntetisk id.
 */
function endId(
  edge: DiagramEdge,
  end: 'source' | 'target',
  nodes: ReadonlyMap<string, NodeLayout>,
  rows: Map<string, Outline>,
  doc: DiagramDocument,
): string {
  const id = edge[end];
  const node = nodes.get(id);
  const index = rowIndexFor(doc, edge, end);
  if (!node || index === null) return id;
  // Linjen går ud af den side af tabellen, der vender mod den anden ende, ud for rækken.
  const other = nodes.get(edge[end === 'source' ? 'target' : 'source']);
  const toLeft = other ? sidesOf(edge, nodes)[end === 'source' ? 0 : 1] === 'left' : true;
  const rowId = `${id}#row:${index}:${toLeft ? 'left' : 'right'}`;
  // Et lille kvadrat centreret på kanten ud for rækkens midte: linjen forlader det ved siden af tabellen.
  const mid = rowCenter(node.y, index);
  rows.set(rowId, {
    x: (toLeft ? node.x : node.x + node.width) - 1,
    y: mid - 1,
    width: 2,
    height: 2,
  });
  return rowId;
}

const sidesOf = (edge: DiagramEdge, nodes: ReadonlyMap<string, NodeLayout>) =>
  erSides(nodes.get(edge.source) as NodeLayout, nodes.get(edge.target) as NodeLayout, [
    forcedSide(edge, 'source'),
    forcedSide(edge, 'target'),
  ]);

/** Rækkens lodrette midte for en entitet, der står på `top`: kant, overskrift og polstring, så rækker over. */
export const rowCenter = (top: number, index: number) =>
  top +
  ENTITY_STYLE.border +
  ENTITY_STYLE.headerHeight +
  ENTITY_STYLE.bodyPadding +
  (index + 0.5) * ENTITY_STYLE.row;
