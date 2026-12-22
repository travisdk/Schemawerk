// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { PROCESS_NODE, STORE_NODE } from './constants';

/**
 * Niveauerne ligger fladt i ét dokument: `node.data.parent` er den proces, hvis underdiagram
 * noden står i. En strøm til eller fra forælderens kant har `data.level` (processen) og
 * `data.boundary` (forælderens strøm); dens ydre ende er en node på et niveau højere oppe.
 */

const text = (value: unknown) => (typeof value === 'string' ? value : null);

export const nodeById = (doc: DiagramDocument, id: string | null | undefined) =>
  id ? doc.nodes.find((n) => n.id === id) : undefined;

export const parentOf = (node: DiagramNode | undefined): string | null => text(node?.data.parent);

export const boundaryOf = (edge: DiagramEdge): string | null => text(edge.data.boundary);

export const flowName = (edge: DiagramEdge): string => text(edge.data.label) ?? '';

export function levelOf(doc: DiagramDocument, edge: DiagramEdge): string | null {
  return text(edge.data.level) ?? parentOf(nodeById(doc, edge.source));
}

export const nodesAt = (doc: DiagramDocument, scope: string | null) =>
  doc.nodes.filter((n) => parentOf(n) === scope);

export const flowsAt = (doc: DiagramDocument, scope: string | null) =>
  doc.edges.filter((e) => levelOf(doc, e) === scope);

/** Forælderens strømme ind og ud af processen; de vises på underdiagrammets kant. */
export function parentFlows(doc: DiagramDocument, scope: string) {
  const above = flowsAt(doc, parentOf(nodeById(doc, scope)));
  return above
    .filter((e) => e.source === scope || e.target === scope)
    .map((edge) => ({ edge, input: edge.target === scope }));
}

export const isDecomposed = (doc: DiagramDocument, id: string) =>
  doc.nodes.some((n) => parentOf(n) === id);

/** Elementet og alt i dets underdiagrammer. */
export function subtree(doc: DiagramDocument, id: string): Set<string> {
  const found = new Set([id]);
  for (let size = 0; size !== found.size;) {
    size = found.size;
    for (const n of doc.nodes) {
      const parent = parentOf(n);
      if (parent && found.has(parent)) found.add(n.id);
    }
  }
  return found;
}

export const ownNumber = (node: DiagramNode) =>
  typeof node.data.number === 'number' ? node.data.number : 0;

/** Næste løbenummer: blandt søskende for processer, i hele dokumentet for datalagre. */
export function nextNumber(doc: DiagramDocument, type: string, parent: string | null): number {
  const peers = doc.nodes.filter(
    (n) => n.type === type && (type === STORE_NODE || parentOf(n) === parent),
  );
  return Math.max(0, ...peers.map(ownNumber)) + 1;
}

/**
 * Det viste nummer: `1`, `1.1`, `1.2.3`; datalagre `D1`. Står der kun én proces øverst, er det
 * kontekstdiagrammets system (nummer 0), og dens delprocesser nummereres 1, 2 …
 */
export function numberOf(doc: DiagramDocument, node: DiagramNode): string {
  if (node.type === STORE_NODE) return `D${ownNumber(node)}`;
  if (node.type !== PROCESS_NODE) return '';
  const chain = [node];
  const seen = new Set([node.id]);
  for (;;) {
    const parent = nodeById(doc, parentOf(chain[0]));
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    chain.unshift(parent);
  }
  const top = nodesAt(doc, null).filter((n) => n.type === PROCESS_NODE);
  if (top.length !== 1 || chain[0]?.id !== top[0]?.id) return chain.map(ownNumber).join('.');
  return chain.length === 1 ? '0' : chain.slice(1).map(ownNumber).join('.');
}
