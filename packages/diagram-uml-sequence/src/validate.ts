import type { DiagramDocument, ValidationIssue } from '@diagrammix/core';
import { MESSAGES, PARTICIPANT_NODE, SEQ_ACTOR_NODE } from './constants';

export function validateSequenceDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  doc.nodes.forEach((node, i) => {
    if (node.type !== PARTICIPANT_NODE && node.type !== SEQ_ACTOR_NODE) {
      issues.push({ path: `nodes[${i}].type`, message: `Ukendt elementtype "${node.type}"` });
    }
  });
  doc.edges.forEach((edge, i) => {
    if (!MESSAGES[edge.type]) {
      issues.push({ path: `edges[${i}].type`, message: `Ukendt beskedtype "${edge.type}"` });
    }
    if (edge.data.label !== undefined && typeof edge.data.label !== 'string') {
      issues.push({ path: `edges[${i}].data.label`, message: 'Skal være en tekst' });
    }
  });
  return issues;
}
