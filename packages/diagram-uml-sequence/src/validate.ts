// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import {
  ELSE_NODE,
  FRAGMENT_NODE,
  FRAGMENT_OPERATORS,
  MESSAGES,
  PARTICIPANT_NODE,
  REF_EDGE,
  SEQ_ACTOR_NODE,
} from './constants';
import { sequenceStructure } from './structure';
import { t } from './messages';

const KNOWN_NODES = new Set([PARTICIPANT_NODE, SEQ_ACTOR_NODE, FRAGMENT_NODE, ELSE_NODE]);

export function validateSequenceDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const s = sequenceStructure(doc);
  const types = new Map(doc.nodes.map((n) => [n.id, n.type]));
  const isContainer = (id: unknown) =>
    typeof id === 'string' && (types.get(id) === FRAGMENT_NODE || types.get(id) === ELSE_NODE);
  doc.nodes.forEach((node, i) => {
    if (!KNOWN_NODES.has(node.type)) {
      issues.push({
        path: `nodes[${i}].type`,
        message: t('validation.unknownElementType', { type: node.type }),
      });
    }
    if (node.type === FRAGMENT_NODE) {
      const op = node.data.operator;
      if (typeof op !== 'string' || !FRAGMENT_OPERATORS[op]) {
        issues.push({
          path: `nodes[${i}].data.operator`,
          message: t('validation.unknownFrameType'),
        });
      }
      if (node.data.in !== undefined && !isContainer(node.data.in)) {
        issues.push({ path: `nodes[${i}].data.in`, message: t('validation.notAFrame') });
      } else if (node.data.in !== undefined && s.parentOf.get(node.id) === null) {
        issues.push({ path: `nodes[${i}].data.in`, message: t('validation.frameCycle') });
      }
    }
    if (node.type === ELSE_NODE && types.get(String(node.data.fragment)) !== FRAGMENT_NODE) {
      issues.push({ path: `nodes[${i}].data.fragment`, message: t('validation.notAFrame') });
    }
  });
  doc.edges.forEach((edge, i) => {
    if (!MESSAGES[edge.type] && edge.type !== REF_EDGE) {
      issues.push({
        path: `edges[${i}].type`,
        message: t('validation.unknownMessageType', { type: edge.type }),
      });
    }
    if (edge.data.activate !== undefined && typeof edge.data.activate !== 'boolean') {
      issues.push({ path: `edges[${i}].data.activate`, message: t('validation.mustBeBoolean') });
    }
    if (edge.data.label !== undefined && typeof edge.data.label !== 'string') {
      issues.push({ path: `edges[${i}].data.label`, message: t('validation.mustBeText') });
    }
    if (edge.data.in !== undefined && !isContainer(edge.data.in)) {
      issues.push({ path: `edges[${i}].data.in`, message: t('validation.notAFrame') });
    }
  });
  return issues;
}
