// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { attributesOf, indexesOf, type EntityIndex } from '@schemawerk/diagram-er';

/**
 * Mærket `data.code` fortæller, hvad koden har leveret, så en opdatering kan skelne «slettet i
 * koden» fra «tegnet i diagrammet». Det ligger i den frie `data` og kræver ingen ny filversion.
 */
export interface NodeMark {
  /** Tabelnavnet i koden (småt). */
  readonly key: string;
  readonly members: readonly string[];
  readonly indexes: readonly string[];
}

export type EfSource = 'context' | 'snapshot';

export interface EdgeMark {
  /** Relationsteksten koden gav; en anden tekst er skrevet i diagrammet. */
  readonly label: string;
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];

const objectOf = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export function nodeMark(node: DiagramNode): NodeMark | null {
  const o = objectOf(node.data.code);
  return typeof o?.key === 'string'
    ? { key: o.key, members: strings(o.members), indexes: strings(o.indexes) }
    : null;
}

export function edgeMark(edge: DiagramEdge): EdgeMark | null {
  const o = objectOf(edge.data.code);
  return o ? { label: typeof o.label === 'string' ? o.label : '' } : null;
}

export const labelOf = (edge: DiagramEdge) =>
  typeof edge.data.label === 'string' ? edge.data.label : '';

export const indexKey = (i: EntityIndex) =>
  `${i.unique ? 'u' : 'i'}(${i.columns.join(',')})${i.filter ?? ''}`.toLowerCase();

export function markOfEntity(node: DiagramNode): NodeMark {
  return {
    key: node.text.toLowerCase(),
    members: attributesOf(node).map((a) => a.name.toLowerCase()),
    indexes: indexesOf(node).map(indexKey),
  };
}

/** Kilden diagrammet sidst blev læst fra; en opdatering skal bruge den samme. */
export function sourceOfDocument(doc: DiagramDocument): EfSource | null {
  for (const node of doc.nodes) {
    const source = objectOf(node.data.code)?.source;
    if (source === 'context' || source === 'snapshot') return source;
  }
  return null;
}

export const markNode = (node: DiagramNode, mark: NodeMark, source?: EfSource): DiagramNode => ({
  ...node,
  data: {
    ...node.data,
    code: {
      key: mark.key,
      members: [...mark.members],
      indexes: [...mark.indexes],
      ...(source ? { source } : {}),
    },
  },
});

export const markEdge = (edge: DiagramEdge, label: string): DiagramEdge => ({
  ...edge,
  data: { ...edge.data, code: { label } },
});

/** Mærker alt i et netop importeret diagram. */
export function markDocument(doc: DiagramDocument, source?: EfSource): DiagramDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) => markNode(n, markOfEntity(n), source)),
    edges: doc.edges.map((e) => markEdge(e, labelOf(e))),
  };
}
