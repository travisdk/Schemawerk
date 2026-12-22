// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { isFiniteNumber } from '@schemawerk/diagram-common';
import {
  CONTROL_FLOW,
  END_NODE,
  FLOW_END_NODE,
  FLOW_NODES,
  LANE_NODE,
  START_NODE,
} from './constants';
import { t } from './messages';

export function validateActivityDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const typeOf = new Map(doc.nodes.map((n) => [n.id, n.type]));
  const known = new Set<string>([...FLOW_NODES, LANE_NODE]);
  doc.nodes.forEach((node, i) => {
    const path = `nodes[${i}]`;
    if (!known.has(node.type)) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownElementType', { type: node.type }),
      });
    }
    if (!isFiniteNumber(node.data.x) || !isFiniteNumber(node.data.y)) {
      issues.push({ path: `${path}.data`, message: t('validation.missingPosition') });
    }
    const lane = node.data.lane;
    if (lane !== undefined) {
      if (node.type === LANE_NODE) {
        issues.push({
          path: `${path}.data.lane`,
          message: t('validation.laneInLane'),
        });
      } else if (typeof lane !== 'string' || typeOf.get(lane) !== LANE_NODE) {
        issues.push({ path: `${path}.data.lane`, message: t('validation.notALane') });
      }
    }
  });
  doc.edges.forEach((edge, i) => {
    const path = `edges[${i}]`;
    if (edge.type !== CONTROL_FLOW) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownEdgeType', { type: edge.type }),
      });
    }
    const source = typeOf.get(edge.source);
    const target = typeOf.get(edge.target);
    if (source === LANE_NODE || target === LANE_NODE) {
      issues.push({ path, message: t('validation.laneConnected') });
    }
    if (target === START_NODE) issues.push({ path, message: t('validation.initialIncoming') });
    if (source === END_NODE || source === FLOW_END_NODE) {
      issues.push({ path, message: t('validation.finalOutgoing') });
    }
    if (edge.source === edge.target) issues.push({ path, message: t('validation.selfFlow') });
    if (edge.data.label !== undefined && typeof edge.data.label !== 'string') {
      issues.push({ path: `${path}.data.label`, message: t('validation.mustBeText') });
    }
  });
  return issues;
}
