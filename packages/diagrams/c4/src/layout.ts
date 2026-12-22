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
  type Rect,
} from '@schemawerk/core';
import {
  layoutWithLabels,
  nodePosition,
  routeEdges,
  routingOf,
  unionRects,
  type Outline,
  type RelationGeometry,
} from '@schemawerk/diagram-common';
import { DERIVED_EDGE, RELATIONS, isElementType, type BoundaryKind } from './constants';
import { isLegendOn } from './legend';
import { measureBox, type BoxData } from './measure';
import { isBoundary, zoneOf, visibleAt } from './model';
import { isDerived, relationsAt } from './derived';
import { t } from './messages';

export const BOUNDARY_STYLE = {
  font: { size: 14, weight: 700 } satisfies FontSpec,
  padding: 24,
  title: 32,
  emptyWidth: 240,
  emptyHeight: 160,
  titleGap: 40,
} as const;

export const LEGEND_ID = '@legend';
export const LEGEND_NODE = 'c4.legend';

export interface BoundaryData {
  readonly kind: 'boundary';
  readonly title: string;
  readonly boundaryKind: BoundaryKind;
  readonly color: string | null;
}

export interface LegendItem {
  readonly kind: BoxData['kind'];
  readonly external: boolean;
  readonly label: string;
}

export interface LegendData {
  readonly kind: 'legend';
  readonly items: readonly LegendItem[];
  /** Niveauet har afledte relationer, så forklaringen viser forskellen. */
  readonly derived: boolean;
}

export type C4NodeData = BoxData | BoundaryData | LegendData;

export const c4NodeData = (layout: NodeLayout): C4NodeData => layout.data as unknown as C4NodeData;

export const relationData = (layout: EdgeLayout): RelationGeometry =>
  layout.data as unknown as RelationGeometry;

/** Rammen om et indhold, med luft og plads til titlen; et tomt bliver på sin egen plads. */
function frameOf(
  title: string,
  content: readonly Rect[],
  own: Rect,
  measure: NonNullable<LayoutOptions['measureText']>,
): Rect {
  const s = BOUNDARY_STYLE;
  const titleWidth = Math.ceil(measure(title, s.font)) + s.titleGap;
  if (content.length === 0) {
    return { ...own, width: Math.max(s.emptyWidth, titleWidth), height: s.emptyHeight };
  }
  const u = unionRects(content);
  const width = Math.max(u.width + 2 * s.padding, titleWidth);
  const grow = (width - (u.width + 2 * s.padding)) / 2;
  return {
    x: u.x - s.padding - grow,
    y: u.y - s.padding - s.title,
    width,
    height: u.height + 2 * s.padding + s.title,
  };
}

/** Rammerne rundt om grænserne (indlejrede, indefra og ud), ud fra de elementer der vises. */
function boundaryRects(
  doc: DiagramDocument,
  shown: Set<string>,
  elements: ReadonlyMap<string, Rect>,
  measure: NonNullable<LayoutOptions['measureText']>,
): Map<string, Rect> {
  const rects = new Map<string, Rect>();
  const visiting = new Set<string>();
  const rectOf = (node: DiagramNode): Rect | undefined => {
    if (!isBoundary(node)) return elements.get(node.id);
    const known = rects.get(node.id);
    if (known) return known;
    if (visiting.has(node.id)) return undefined;
    visiting.add(node.id);
    const children = doc.nodes
      .filter((n) => zoneOf(n) === node.id && shown.has(n.id))
      .map(rectOf)
      .filter((r): r is Rect => r !== undefined);
    const own = { ...nodePosition(node), width: 0, height: 0 };
    const rect = frameOf(node.text, children, own, measure);
    rects.set(node.id, rect);
    return rect;
  };
  for (const node of doc.nodes) if (isBoundary(node) && shown.has(node.id)) rectOf(node);
  return rects;
}

function elementLayouts(
  doc: DiagramDocument,
  shown: Set<string>,
  measure: NonNullable<LayoutOptions['measureText']>,
) {
  const rects = new Map<string, Rect>();
  const data = new Map<string, BoxData>();
  for (const node of doc.nodes) {
    if (!shown.has(node.id) || isBoundary(node) || !isElementType(node.type)) continue;
    const box = measureBox(node, measure);
    const at = nodePosition(node);
    rects.set(node.id, { x: at.x, y: at.y, width: box.width, height: box.height });
    data.set(node.id, box.data);
  }
  return { rects, data };
}

function boundaryLayout(node: DiagramNode, rect: Rect, depth: number): NodeLayout {
  const data: BoundaryData = {
    kind: 'boundary',
    title: node.text,
    boundaryKind: (node.data.kind as BoundaryKind | undefined) ?? 'enterprise',
    color: typeof node.data.color === 'string' ? node.data.color : null,
  };
  return {
    id: node.id,
    ...rect,
    zIndex: -100 + depth,
    passThrough: true,
    connectable: false,
    data: data as unknown as Record<string, unknown>,
  };
}

function depthOf(doc: DiagramDocument, id: string): number {
  let depth = 0;
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  for (let node = byId.get(id); node && depth < 20; node = byId.get(zoneOf(node) ?? '')) depth++;
  return depth;
}

/** Forklaringen: de typer der faktisk vises på niveauet, med eksterne som egne linjer. */
function legendItems(doc: DiagramDocument, shown: Set<string>): LegendItem[] {
  const items: LegendItem[] = [];
  for (const node of doc.nodes) {
    if (!shown.has(node.id) || !isElementType(node.type)) continue;
    const box = measureBox(node).data;
    if (items.some((i) => i.kind === box.kind && i.external === box.external)) continue;
    const base = t(`type.${box.kind}`);
    items.push({
      kind: box.kind,
      external: box.external,
      label: box.external ? `${base}, ${t('type.external')}` : base,
    });
  }
  return items;
}

function legendLayout(
  doc: DiagramDocument,
  shown: Set<string>,
  bounds: Rect | null,
  derived: boolean,
): NodeLayout {
  const items = legendItems(doc, shown);
  const at = bounds ? { x: bounds.x, y: bounds.y + bounds.height + 48 } : { x: 0, y: 0 };
  const data: LegendData = { kind: 'legend', items, derived };
  return {
    id: LEGEND_ID,
    ...at,
    width: 240,
    height: 48 + (items.length + (derived ? 1 : 0)) * 24,
    zIndex: 0,
    passThrough: true,
    connectable: false,
    virtual: { id: LEGEND_ID, type: LEGEND_NODE, text: '', data: {} },
    data: data as unknown as Record<string, unknown>,
  };
}

/** En afledt relation har den direktes ender, men er altid stiplet. */
function appearanceFor(edge: DiagramEdge) {
  const base = RELATIONS[edge.type];
  if (!base || !isDerived(edge)) return base;
  return { ...base, style: { ...base.style, line: 'dashed' as const } };
}

function routeRelations(
  doc: DiagramDocument,
  relations: readonly DiagramEdge[],
  outlines: ReadonlyMap<string, Outline>,
) {
  const edges = routeEdges(relations, outlines, appearanceFor, routingOf(doc));
  for (const edge of relations.filter(isDerived)) {
    const laid = edges.get(edge.id);
    if (laid)
      edges.set(edge.id, {
        ...laid,
        data: { ...laid.data, derived: true, edgeType: DERIVED_EDGE },
      });
  }
  return edges;
}

/** Elementer og grænser på et niveau, med forbindelser mellem de elementer der vises. */
export function layoutC4(doc: DiagramDocument, options: LayoutOptions = {}): LayoutResult {
  const measure = options.measureText ?? estimateTextWidth;
  const scope = options.scope ?? null;
  const shown = visibleAt(doc, scope);
  const { rects, data } = elementLayouts(doc, shown, measure);
  const frames = boundaryRects(doc, shown, rects, measure);
  const nodes = new Map<string, NodeLayout>();
  const outlines = new Map<string, Outline>();
  for (const node of doc.nodes) {
    if (!shown.has(node.id)) continue;
    const frame = frames.get(node.id);
    if (isBoundary(node) && frame) {
      nodes.set(node.id, boundaryLayout(node, frame, depthOf(doc, node.id)));
      continue;
    }
    const rect = rects.get(node.id);
    const box = data.get(node.id);
    if (!rect || !box) continue;
    nodes.set(node.id, {
      id: node.id,
      ...rect,
      data: box as unknown as Record<string, unknown>,
    });
    outlines.set(node.id, rect);
  }
  const relations = relationsAt(doc, scope);
  if (isLegendOn(doc)) {
    const all = [...rects.values(), ...frames.values()];
    const bounds = all.length ? unionRects(all) : null;
    const legend = legendLayout(doc, shown, bounds, relations.some(isDerived));
    nodes.set(LEGEND_ID, legend);
  }
  const edges = routeRelations(doc, relations, outlines);
  return layoutWithLabels(nodes, edges, outlines, measure);
}
