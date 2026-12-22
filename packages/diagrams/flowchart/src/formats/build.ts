// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Fælles opbygning af et dokument ud fra det, en tekstimport har læst.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import type { ShapeId } from '@schemawerk/shapes';
import type { ColorId } from '@schemawerk/diagram-common';
import { arrangeFlowchart } from '../arrange';
import { DOCUMENT_KEY, FLOW_EDGE, FLOWCHART_TYPE_ID, LANE_NODE, SHAPE_NODE } from '../constants';
import { t } from '../messages';
import type { Direction } from '../model';

export interface ParsedNode {
  shape: ShapeId;
  text: string;
  role?: 'start' | 'end';
  lane?: string | null;
  color?: ColorId;
}

export interface ParsedEdge {
  readonly source: string;
  readonly target: string;
  readonly label: string;
}

/** Det en import samler op, før dokumentet bygges. */
export class Flow {
  title = '';
  direction: Direction = 'down';
  readonly nodes = new Map<string, ParsedNode>();
  readonly edges: ParsedEdge[] = [];
  /** Baner i den rækkefølge, de optræder: nøgle → navn. */
  readonly lanes = new Map<string, string>();
  readonly warnings = new Set<string>();

  warn(message: string): void {
    this.warnings.add(message);
  }
}

/** En terminator uden indgående pile er en start, og en uden udgående en slut. */
function inferRole(flow: Flow, ref: string, node: ParsedNode): 'start' | 'end' | undefined {
  if (node.role || node.shape !== 'terminator') return node.role;
  if (!flow.edges.some((e) => e.target === ref)) return 'start';
  return flow.edges.some((e) => e.source === ref) ? undefined : 'end';
}

function laneNodes(flow: Flow, ids: Map<string, string>): DiagramNode[] {
  return [...flow.lanes].map(([key, name]) => {
    const id = createId('n');
    ids.set(`lane:${key}`, id);
    return { id, type: LANE_NODE, text: name, data: { x: 0, y: 0 } };
  });
}

function shapeNodes(flow: Flow, ids: Map<string, string>): DiagramNode[] {
  return [...flow.nodes].map(([ref, node]) => {
    const id = createId('n');
    ids.set(ref, id);
    const role = inferRole(flow, ref, node);
    const lane = node.lane ? ids.get(`lane:${node.lane}`) : undefined;
    return {
      id,
      type: SHAPE_NODE,
      text: node.text,
      data: {
        x: 0,
        y: 0,
        shape: node.shape,
        ...(role ? { role } : {}),
        ...(lane ? { lane } : {}),
        ...(node.color ? { color: node.color } : {}),
      },
    };
  });
}

function flowEdges(flow: Flow, ids: ReadonlyMap<string, string>): DiagramEdge[] {
  return flow.edges.flatMap((e) => {
    const source = ids.get(e.source);
    const target = ids.get(e.target);
    if (!source || !target || source === target) return [];
    const data: { label?: string } = e.label ? { label: e.label } : {};
    return [{ id: createId('e'), type: FLOW_EDGE, source, target, data }];
  });
}

/** Dokumentet med alle elementer lagt automatisk ud. */
export function buildDocument(flow: Flow): DiagramDocument {
  const ids = new Map<string, string>();
  const nodes = [...laneNodes(flow, ids), ...shapeNodes(flow, ids)];
  const draft = createDocument({
    id: createId('doc'),
    diagramType: FLOWCHART_TYPE_ID,
    title: flow.title || t('type.importedTitle'),
    nodes,
    edges: flowEdges(flow, ids),
  });
  const styles: DiagramDocument['styles'] =
    flow.direction === 'right' ? { [DOCUMENT_KEY]: { direction: 'right' } } : {};
  const styled = { ...draft, styles };
  const positions = arrangeFlowchart(styled);
  return {
    ...styled,
    nodes: styled.nodes.map((n) => {
      const p = positions.get(n.id);
      return p ? { ...n, data: { ...n.data, x: p.x, y: p.y } } : n;
    }),
  };
}
