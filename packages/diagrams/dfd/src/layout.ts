// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  DiagramEdge,
  EdgeLayout,
  LayoutOptions,
  LayoutResult,
  NodeLayout,
} from '@schemawerk/core';
import {
  layoutWithLabels,
  nodePosition,
  routeEdges,
  routingOf,
  type EdgeAppearance,
  type Outline,
  type RelationGeometry,
} from '@schemawerk/diagram-common';
import { boundaryLayout } from './boundary';
import { copiedStores } from './copies';
import { FLOW_EDGE, FRAME_ID, PROCESS_NODE, STORE_NODE, portId } from './constants';
import { measureElement } from './measure';
import { t } from './messages';
import { boundaryOf, flowsAt, isDecomposed, nodesAt, numberOf } from './model';
import { notationOf, type Notation } from './notation';
import { flowWarning, processWarnings } from './validate';

export type ElementKind = 'process' | 'store' | 'external';

/** Det nodekomponenten og SVG-eksporten skal bruge for et element. */
export interface ElementData {
  readonly kind: ElementKind;
  readonly name: string;
  readonly lines: readonly string[];
  readonly number: string;
  readonly notation: Notation;
  /** Datalageret står der mere end én gang på niveauet. */
  readonly copy: boolean;
  /** Processen har et underdiagram. */
  readonly decomposed: boolean;
  readonly warnings: readonly string[];
}

export const elementData = (layout: NodeLayout) => layout.data as unknown as ElementData;

export type FlowGeometry = RelationGeometry & { readonly warning?: string };

export const flowData = (layout: EdgeLayout) => layout.data as unknown as FlowGeometry;

const KINDS: Readonly<Record<string, ElementKind>> = {
  [PROCESS_NODE]: 'process',
  [STORE_NODE]: 'store',
};

/** En datastrøm: en pil med navnet på dataene. */
function flowAppearance(edge: DiagramEdge): EdgeAppearance | undefined {
  if (edge.type !== FLOW_EDGE) return undefined;
  return {
    style: {
      line: 'solid',
      sourceEnd: 'none',
      targetEnd: 'filled-arrow',
      labels: 'name',
      labelCaption: t('relation.data'),
    },
  };
}

function elementLayouts(doc: DiagramDocument, scope: string | null, options: LayoutOptions) {
  const notation = notationOf(doc);
  const nodes = new Map<string, NodeLayout>();
  const copies = copiedStores(doc, scope);
  for (const node of nodesAt(doc, scope)) {
    const copy = copies.has(node.id);
    // Yourdon/DeMarco markerer en kopi med en stjerne ved navnet.
    const shownName = copy && notation === 'yourdon' ? `${node.text} *` : node.text;
    const { width, height, lines } = measureElement(
      node.type,
      shownName,
      notation,
      options.measureText,
      node.data,
    );
    const data: ElementData = {
      kind: KINDS[node.type] ?? 'external',
      name: node.text,
      lines,
      number: numberOf(doc, node),
      notation,
      copy,
      decomposed: isDecomposed(doc, node.id),
      warnings: processWarnings(doc, node),
    };
    const { x, y } = nodePosition(node);
    const shown = { id: node.id, x, y, width, height };
    nodes.set(node.id, { ...shown, data: data as unknown as Record<string, unknown> });
  }
  return nodes;
}

/** Omridset linjerne klippes til: en proces er en cirkel hos Yourdon/DeMarco. */
function outline(node: NodeLayout): Outline {
  const d = node.data as Partial<ElementData>;
  const round = d.kind === 'process' && d.notation === 'yourdon';
  return round ? { ...node, shape: 'ellipse' } : node;
}

/** En strøm fra eller til kanten starter eller slutter ved porten i stedet for ved den ydre node. */
function viaPort(edge: DiagramEdge, inside: ReadonlyMap<string, NodeLayout>): DiagramEdge {
  const boundary = boundaryOf(edge);
  if (!boundary) return edge;
  return inside.has(edge.target)
    ? { ...edge, source: portId(boundary) }
    : { ...edge, target: portId(boundary) };
}

/** Kun det åbne niveau vises; i et underdiagram med rammen og forælderens strømme på dens kant. */
export function layoutDfd(doc: DiagramDocument, options: LayoutOptions = {}): LayoutResult {
  const scope = options.scope ?? null;
  const elements = elementLayouts(doc, scope, options);
  const boundary = scope ? boundaryLayout(doc, scope, [...elements.values()]) : [];
  const nodes = new Map([...boundary.map((n) => [n.id, n] as const), ...elements]);
  const flows = flowsAt(doc, scope);
  // Rammen er ingen forhindring: alt i underdiagrammet ligger inden i den.
  const outlines = new Map(
    [...nodes].filter(([id]) => id !== FRAME_ID).map(([id, n]) => [id, outline(n)]),
  );
  const routed = routeEdges(
    flows.map((e) => viaPort(e, elements)),
    outlines,
    flowAppearance,
    routingOf(doc),
  );
  for (const edge of flows) {
    const laid = routed.get(edge.id);
    const warning = flowWarning(doc, edge);
    if (laid && warning) routed.set(edge.id, { ...laid, data: { ...laid.data, warning } });
  }
  const covering = new Map([...nodes].filter(([id]) => id !== FRAME_ID));
  return layoutWithLabels(nodes, routed, covering, options.measureText);
}
