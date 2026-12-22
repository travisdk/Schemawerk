// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { isFiniteNumber } from '@schemawerk/diagram-common';
import { CHOICE_NODE, FINAL_NODE, INITIAL_NODE, STATE_NODE, TRANSITION } from './constants';
import { t } from './messages';

export function validateStateDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const typeOf = new Map(doc.nodes.map((n) => [n.id, n.type]));
  const parentOf = new Map(doc.nodes.map((n) => [n.id, n.data.parent]));
  doc.nodes.forEach((node, i) => {
    const path = `nodes[${i}]`;
    if (![STATE_NODE, INITIAL_NODE, FINAL_NODE, CHOICE_NODE].includes(node.type)) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownElementType', { type: node.type }),
      });
    }
    if (!isFiniteNumber(node.data.x) || !isFiniteNumber(node.data.y)) {
      issues.push({ path: `${path}.data`, message: t('validation.missingPosition') });
    }
    const activities = node.data.activities;
    if (
      activities !== undefined &&
      !(Array.isArray(activities) && activities.every((a) => typeof a === 'string'))
    ) {
      issues.push({ path: `${path}.data.activities`, message: t('validation.mustBeTextList') });
    }
    const parent = node.data.parent;
    if (parent !== undefined) {
      if (typeof parent !== 'string' || typeOf.get(parent) !== STATE_NODE) {
        issues.push({ path: `${path}.data.parent`, message: t('validation.notAState') });
      } else {
        // Ingen ringe: følg forældrene op og se om vi kommer tilbage hertil.
        const seen = new Set<string>([node.id]);
        let p: unknown = parent;
        while (typeof p === 'string') {
          if (seen.has(p)) {
            issues.push({
              path: `${path}.data.parent`,
              message: t('validation.cycle'),
            });
            break;
          }
          seen.add(p);
          p = parentOf.get(p);
        }
      }
    }
  });
  doc.edges.forEach((edge, i) => {
    const path = `edges[${i}]`;
    if (edge.type !== TRANSITION) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownEdgeType', { type: edge.type }),
      });
    }
    if (typeOf.get(edge.target) === INITIAL_NODE) {
      issues.push({ path, message: t('validation.initialIncoming') });
    }
    if (typeOf.get(edge.source) === FINAL_NODE) {
      issues.push({ path, message: t('validation.finalOutgoing') });
    }
    if (edge.source === edge.target && typeOf.get(edge.source) !== STATE_NODE) {
      issues.push({ path, message: t('validation.selfTransition') });
    }
    if (edge.data.label !== undefined && typeof edge.data.label !== 'string') {
      issues.push({ path: `${path}.data.label`, message: t('validation.mustBeText') });
    }
  });
  return issues;
}
