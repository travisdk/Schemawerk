// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode, ValidationIssue } from '@schemawerk/core';
import { isFiniteNumber } from '@schemawerk/diagram-common';
import { EXTERNAL_NODE, FLOW_EDGE, PROCESS_NODE, STORE_NODE } from './constants';
import { t } from './messages';
import { boundaryOf, isDecomposed, nodeById, parentFlows, parentOf } from './model';

const NODE_TYPES = new Set([PROCESS_NODE, STORE_NODE, EXTERNAL_NODE]);

/** Må der gå en datastrøm mellem de to typer? Mindst den ene ende skal være en proces. */
export const flowAllowed = (source: string | undefined, target: string | undefined) =>
  source === PROCESS_NODE || target === PROCESS_NODE;

/** Advarslen for en strøm uden en proces i nogen ende; null når den er i orden. */
export function flowWarning(doc: DiagramDocument, edge: DiagramEdge): string | null {
  const [source, target] = [edge.source, edge.target].map((id) => nodeById(doc, id)?.type);
  if (flowAllowed(source, target)) return null;
  return source === STORE_NODE && target === STORE_NODE
    ? t('warning.storeToStore')
    : source === EXTERNAL_NODE && target === EXTERNAL_NODE
      ? t('warning.externalToExternal')
      : t('warning.externalToStore');
}

/** En proces bør have både ind- og udgående strømme. */
export function processWarnings(doc: DiagramDocument, node: DiagramNode): string[] {
  if (node.type !== PROCESS_NODE) return [];
  const input = doc.edges.some((e) => e.target === node.id);
  const output = doc.edges.some((e) => e.source === node.id);
  return [
    ...(input ? [] : [t('warning.noInput', { name: node.text })]),
    ...(output ? [] : [t('warning.noOutput', { name: node.text })]),
  ];
}

/** Forælderens strømme, der ikke er ført videre i et underdiagram med indhold. */
export function unattachedFlows(doc: DiagramDocument, scope: string) {
  if (!isDecomposed(doc, scope)) return [];
  const attached = new Set(doc.edges.map(boundaryOf));
  return parentFlows(doc, scope).filter((f) => !attached.has(f.edge.id));
}

function nodeErrors(doc: DiagramDocument, node: DiagramNode): string[] {
  if (!NODE_TYPES.has(node.type)) return [t('validation.unknownElementType', { type: node.type })];
  const errors = [];
  if (!isFiniteNumber(node.data.x) || !isFiniteNumber(node.data.y))
    errors.push(t('validation.missingPosition'));
  const parent = parentOf(node);
  if (parent && nodeById(doc, parent)?.type !== PROCESS_NODE)
    errors.push(t('validation.parent', { name: node.text }));
  return errors;
}

function edgeErrors(doc: DiagramDocument, edge: DiagramEdge): string[] {
  if (edge.type !== FLOW_EDGE) return [t('validation.unknownRelation', { type: edge.type })];
  const boundary = boundaryOf(edge);
  if (boundary && !doc.edges.some((e) => e.id === boundary)) return [t('validation.boundary')];
  if (edge.data.label !== undefined && typeof edge.data.label !== 'string')
    return [t('validation.mustBeText')];
  return [];
}

/** Fejl: ukendte elementer og brudte henvisninger. Advarsler: reglerne for dataflow. */
export function validateDfd(doc: DiagramDocument): ValidationIssue[] {
  const warning = (path: string, message: string) => ({
    path,
    message,
    severity: 'warning' as const,
  });
  const nodes = doc.nodes.flatMap((node, i) => [
    ...nodeErrors(doc, node).map((message) => ({ path: `nodes[${i}]`, message })),
    ...processWarnings(doc, node).map((m) => warning(`nodes[${i}]`, m)),
    ...(node.type === PROCESS_NODE ? unattachedFlows(doc, node.id) : []).map((f) =>
      warning(`nodes[${i}]`, t('warning.unattached', { name: String(f.edge.data.label ?? '') })),
    ),
  ]);
  const edges = doc.edges.flatMap((edge, i) => {
    const rule = flowWarning(doc, edge);
    return [
      ...edgeErrors(doc, edge).map((message) => ({ path: `edges[${i}]`, message })),
      ...(rule ? [warning(`edges[${i}]`, rule)] : []),
    ];
  });
  return [...nodes, ...edges];
}
