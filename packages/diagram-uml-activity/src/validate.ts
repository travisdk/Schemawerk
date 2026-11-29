// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@diagrammix/core';
import { isFiniteNumber } from '@diagrammix/uml-common';
import {
  CONTROL_FLOW,
  END_NODE,
  FLOW_END_NODE,
  FLOW_NODES,
  LANE_NODE,
  START_NODE,
} from './constants';

export function validateActivityDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const typeOf = new Map(doc.nodes.map((n) => [n.id, n.type]));
  const known = new Set<string>([...FLOW_NODES, LANE_NODE]);
  doc.nodes.forEach((node, i) => {
    const path = `nodes[${i}]`;
    if (!known.has(node.type)) {
      issues.push({ path: `${path}.type`, message: `Ukendt elementtype "${node.type}"` });
    }
    if (!isFiniteNumber(node.data.x) || !isFiniteNumber(node.data.y)) {
      issues.push({ path: `${path}.data`, message: 'Mangler gyldig position (x, y)' });
    }
    const lane = node.data.lane;
    if (lane !== undefined) {
      if (node.type === LANE_NODE) {
        issues.push({
          path: `${path}.data.lane`,
          message: 'En svømmebane kan ikke ligge i en anden',
        });
      } else if (typeof lane !== 'string' || typeOf.get(lane) !== LANE_NODE) {
        issues.push({ path: `${path}.data.lane`, message: 'Peger ikke på en svømmebane' });
      }
    }
  });
  doc.edges.forEach((edge, i) => {
    const path = `edges[${i}]`;
    if (edge.type !== CONTROL_FLOW) {
      issues.push({ path: `${path}.type`, message: `Ukendt kanttype "${edge.type}"` });
    }
    const source = typeOf.get(edge.source);
    const target = typeOf.get(edge.target);
    if (source === LANE_NODE || target === LANE_NODE) {
      issues.push({ path, message: 'En svømmebane kan ikke forbindes' });
    }
    if (target === START_NODE)
      issues.push({ path, message: 'Et startpunkt kan ikke have indgående flow' });
    if (source === END_NODE || source === FLOW_END_NODE) {
      issues.push({ path, message: 'Et slutpunkt kan ikke have udgående flow' });
    }
    if (edge.source === edge.target)
      issues.push({ path, message: 'Et flow kan ikke gå til sig selv' });
    if (edge.data.label !== undefined && typeof edge.data.label !== 'string') {
      issues.push({ path: `${path}.data.label`, message: 'Skal være en tekst' });
    }
  });
  return issues;
}
