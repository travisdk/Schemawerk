import {
  estimateTextWidth,
  wrapText,
  type DiagramDocument,
  type DiagramNode,
  type EdgeLayout,
  type FontSpec,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
  type TextMeasurer,
} from '@diagrammix/core';
import {
  nodePosition,
  routeRelation,
  unionRects,
  type RelationGeometry,
} from '@diagrammix/uml-common';
import { classSpecOf, type ClassSpec } from './class-text';
import { CLASS_NODE, NOTE_NODE, relationOf, STEREOTYPES } from './constants';

export const CLASS_STYLE = {
  name: { size: 14, weight: 700 } satisfies FontSpec,
  stereotype: { size: 12, weight: 400 } satisfies FontSpec,
  member: { size: 13, weight: 400 } satisfies FontSpec,
  paddingX: 12,
  headerPaddingY: 8,
  nameLine: 20,
  stereotypeLine: 16,
  memberLine: 19,
  compartmentPaddingY: 5,
  emptyCompartment: 10,
  minWidth: 140,
} as const;

export const NOTE_STYLE = {
  font: { size: 13, weight: 400 } satisfies FontSpec,
  padding: 10,
  fold: 12,
  line: 18,
  maxTextWidth: 220,
  minWidth: 120,
} as const;

export interface ClassNodeData extends ClassSpec {
  readonly kind: 'class';
  readonly italic: boolean;
  readonly headerHeight: number;
  readonly attributesHeight: number;
  readonly operationsHeight: number;
}

export interface NoteNodeData {
  readonly kind: 'note';
  readonly lines: readonly string[];
}

export type UmlNodeData = ClassNodeData | NoteNodeData;

export function umlNodeData(layout: NodeLayout): UmlNodeData {
  return layout.data as unknown as UmlNodeData;
}

export function relationData(layout: EdgeLayout): RelationGeometry {
  return layout.data as unknown as RelationGeometry;
}

function compartmentHeight(count: number): number {
  return count === 0
    ? CLASS_STYLE.emptyCompartment
    : count * CLASS_STYLE.memberLine + 2 * CLASS_STYLE.compartmentPaddingY;
}

export function measureClass(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; data: ClassNodeData } {
  const spec = classSpecOf(node);
  const stereo = spec.stereotype ? `«${spec.stereotype}»` : '';
  const widths = [
    measure(spec.name || ' ', CLASS_STYLE.name),
    stereo ? measure(stereo, CLASS_STYLE.stereotype) : 0,
    ...[...spec.attributes, ...spec.operations].map((m) => measure(m, CLASS_STYLE.member)),
  ];
  const width = Math.max(
    CLASS_STYLE.minWidth,
    Math.ceil(Math.max(...widths)) + 2 * CLASS_STYLE.paddingX + 2,
  );
  const headerHeight =
    2 * CLASS_STYLE.headerPaddingY +
    CLASS_STYLE.nameLine +
    (stereo ? CLASS_STYLE.stereotypeLine : 0);
  const attributesHeight = compartmentHeight(spec.attributes.length);
  const operationsHeight = compartmentHeight(spec.operations.length);
  return {
    width,
    height: headerHeight + attributesHeight + operationsHeight,
    data: {
      kind: 'class',
      ...spec,
      italic: spec.stereotype === STEREOTYPES.abstract,
      headerHeight,
      attributesHeight,
      operationsHeight,
    },
  };
}

export function measureNote(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; data: NoteNodeData } {
  const lines = node.text
    .split('\n')
    .flatMap((paragraph) => wrapText(paragraph, NOTE_STYLE.maxTextWidth, NOTE_STYLE.font, measure));
  const textWidth = Math.max(0, ...lines.map((l) => Math.ceil(measure(l, NOTE_STYLE.font))));
  return {
    width: Math.max(NOTE_STYLE.minWidth, textWidth + 2 * NOTE_STYLE.padding + NOTE_STYLE.fold),
    height: Math.max(1, lines.length) * NOTE_STYLE.line + 2 * NOTE_STYLE.padding,
    data: { kind: 'note', lines },
  };
}

export function measureNode(node: DiagramNode, measure?: TextMeasurer) {
  return node.type === NOTE_NODE ? measureNote(node, measure) : measureClass(node, measure);
}

/** Klassediagrammer placeres frit: positionen kommer fra dokumentet, størrelsen fra indholdet. */
export function layoutClassDiagram(
  doc: DiagramDocument,
  options: LayoutOptions = {},
): LayoutResult {
  const nodes = new Map<string, NodeLayout>();
  for (const node of doc.nodes) {
    if (node.type !== CLASS_NODE && node.type !== NOTE_NODE) continue;
    const { width, height, data } = measureNode(node, options.measureText);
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
  const edges = new Map<string, EdgeLayout>();
  for (const edge of doc.edges) {
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    const relation = relationOf(edge.type);
    if (!source || !target || !relation) continue;
    const text = (key: string) =>
      typeof edge.data[key] === 'string' ? (edge.data[key] as string) : '';
    const geometry = routeRelation(source, target, relation, {
      label: relation.labels === 'none' ? '' : text('label'),
      sourceLabel: relation.labels === 'all' ? text('sourceLabel') : '',
      targetLabel: relation.labels === 'all' ? text('targetLabel') : '',
    });
    edges.set(edge.id, {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourcePoint: geometry.sourcePoint,
      targetPoint: geometry.targetPoint,
      data: geometry as unknown as Record<string, unknown>,
    });
  }
  return { nodes, edges, bounds: unionRects([...nodes.values()]) };
}
