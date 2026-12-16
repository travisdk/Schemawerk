// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { BRANCH_EDGE, paletteColor, ROOT_NODE, TOPIC_NODE } from './constants';
import { t } from './messages';

/** Mind map-regler: præcis én rod, et sammenhængende træ og gyldige data. */
export function validateMindMap(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const roots = doc.nodes.filter((n) => n.type === ROOT_NODE);
  if (roots.length !== 1) {
    issues.push({
      path: 'nodes',
      message: t('validation.oneRoot', { count: roots.length }),
    });
  }
  doc.nodes.forEach((node, i) => {
    if (node.type !== ROOT_NODE && node.type !== TOPIC_NODE) {
      issues.push({
        path: `nodes[${i}].type`,
        message: t('validation.unknownNodeType', { type: node.type }),
      });
    }
    const { side, collapsed } = node.data;
    if (side !== undefined && side !== 'left' && side !== 'right') {
      issues.push({ path: `nodes[${i}].data.side`, message: t('validation.side') });
    }
    if (collapsed !== undefined && typeof collapsed !== 'boolean') {
      issues.push({ path: `nodes[${i}].data.collapsed`, message: t('validation.boolean') });
    }
  });
  const incoming = new Map<string, number>();
  const parentOf = new Map<string, string>();
  doc.edges.forEach((edge, i) => {
    if (edge.type !== BRANCH_EDGE) {
      issues.push({
        path: `edges[${i}].type`,
        message: t('validation.unknownEdgeType', { type: edge.type }),
      });
    }
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
    parentOf.set(edge.target, edge.source);
  });
  const rootId = roots[0]?.id;
  issues.push(...parentIssues(doc, rootId, incoming));
  if (issues.length === 0 && rootId) {
    for (const node of doc.nodes) {
      const seen = new Set<string>();
      let current: string | undefined = node.id;
      while (current !== undefined && current !== rootId) {
        if (seen.has(current)) {
          issues.push({ path: 'edges', message: t('validation.cycle', { text: node.text }) });
          break;
        }
        seen.add(current);
        current = parentOf.get(current);
      }
      if (issues.length > 0) break;
    }
  }
  for (const [id, style] of Object.entries(doc.styles)) {
    if (style.color !== undefined && !paletteColor(style.color)) {
      issues.push({
        path: `styles.${id}.color`,
        message: t('validation.unknownColor', { color: style.color }),
      });
    }
  }
  return issues;
}

/** Hver node undtagen roden og de frie emner har præcis én forælder; roden og frie emner har ingen. */
function parentIssues(
  doc: DiagramDocument,
  rootId: string | undefined,
  incoming: ReadonlyMap<string, number>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  doc.nodes.forEach((node, i) => {
    const count = incoming.get(node.id) ?? 0;
    const path = `nodes[${i}]`;
    if (node.id === rootId && count > 0) {
      issues.push({ path, message: t('validation.rootHasParent') });
    } else if (node.data.free === true) {
      if (count > 0 || !Number.isFinite(node.data.x) || !Number.isFinite(node.data.y)) {
        issues.push({ path, message: t('validation.free', { text: node.text }) });
      }
    } else if (node.id !== rootId && count !== 1) {
      issues.push({ path, message: t('validation.oneParent', { text: node.text, count }) });
    }
  });
  return issues;
}
