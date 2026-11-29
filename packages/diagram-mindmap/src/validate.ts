// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@diagrammix/core';
import { BRANCH_EDGE, paletteColor, ROOT_NODE, TOPIC_NODE } from './constants';

/** Mind map-regler: præcis én rod, et sammenhængende træ og gyldige data. */
export function validateMindMap(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const roots = doc.nodes.filter((n) => n.type === ROOT_NODE);
  if (roots.length !== 1) {
    issues.push({
      path: 'nodes',
      message: `Et mind map skal have præcis én rod (fandt ${roots.length})`,
    });
  }
  doc.nodes.forEach((node, i) => {
    if (node.type !== ROOT_NODE && node.type !== TOPIC_NODE) {
      issues.push({ path: `nodes[${i}].type`, message: `Ukendt nodetype "${node.type}"` });
    }
    const { side, collapsed } = node.data;
    if (side !== undefined && side !== 'left' && side !== 'right') {
      issues.push({ path: `nodes[${i}].data.side`, message: 'Skal være "left" eller "right"' });
    }
    if (collapsed !== undefined && typeof collapsed !== 'boolean') {
      issues.push({ path: `nodes[${i}].data.collapsed`, message: 'Skal være true eller false' });
    }
  });
  const incoming = new Map<string, number>();
  const parentOf = new Map<string, string>();
  doc.edges.forEach((edge, i) => {
    if (edge.type !== BRANCH_EDGE) {
      issues.push({ path: `edges[${i}].type`, message: `Ukendt kanttype "${edge.type}"` });
    }
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
    parentOf.set(edge.target, edge.source);
  });
  const rootId = roots[0]?.id;
  doc.nodes.forEach((node, i) => {
    const count = incoming.get(node.id) ?? 0;
    if (node.id === rootId && count > 0) {
      issues.push({ path: `nodes[${i}]`, message: 'Roden kan ikke have en forælder' });
    } else if (node.id !== rootId && count !== 1) {
      issues.push({
        path: `nodes[${i}]`,
        message: `Emnet "${node.text}" skal have præcis én forælder (har ${count})`,
      });
    }
  });
  if (issues.length === 0 && rootId) {
    for (const node of doc.nodes) {
      const seen = new Set<string>();
      let current: string | undefined = node.id;
      while (current !== undefined && current !== rootId) {
        if (seen.has(current)) {
          issues.push({ path: 'edges', message: `Kanterne danner en løkke ved "${node.text}"` });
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
      issues.push({ path: `styles.${id}.color`, message: `Ukendt farve "${style.color}"` });
    }
  }
  return issues;
}
