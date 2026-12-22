// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { isFiniteNumber } from '@schemawerk/diagram-common';
import { resolveKind } from './commands';
import { ACTOR_NODE, SYSTEM_NODE, USECASE_NODE, USECASE_RELATIONS } from './constants';
import { t } from './messages';

export function validateUseCaseDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const typeOf = new Map(doc.nodes.map((n) => [n.id, n.type]));
  doc.nodes.forEach((node, i) => {
    const path = `nodes[${i}]`;
    if (![ACTOR_NODE, USECASE_NODE, SYSTEM_NODE].includes(node.type)) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownElementType', { type: node.type }),
      });
    }
    if (!isFiniteNumber(node.data.x) || !isFiniteNumber(node.data.y)) {
      issues.push({ path: `${path}.data`, message: t('validation.missingPosition') });
    }
    const system = node.data.system;
    if (system !== undefined) {
      if (node.type !== USECASE_NODE) {
        issues.push({
          path: `${path}.data.system`,
          message: t('validation.onlyUseCasesInSystem'),
        });
      } else if (typeof system !== 'string' || typeOf.get(system) !== SYSTEM_NODE) {
        issues.push({ path: `${path}.data.system`, message: t('validation.notASystem') });
      }
    }
  });
  doc.edges.forEach((edge, i) => {
    const path = `edges[${i}]`;
    if (!USECASE_RELATIONS[edge.type]) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownRelation', { type: edge.type }),
      });
      return;
    }
    const allowed = resolveKind(
      typeOf.get(edge.source) ?? '',
      typeOf.get(edge.target) ?? '',
      edge.type,
    );
    if (allowed !== edge.type) {
      issues.push({ path, message: t('validation.cannotConnect', { type: edge.type }) });
    }
    if (edge.data.label !== undefined && typeof edge.data.label !== 'string') {
      issues.push({ path: `${path}.data.label`, message: t('validation.mustBeText') });
    }
  });
  return issues;
}
