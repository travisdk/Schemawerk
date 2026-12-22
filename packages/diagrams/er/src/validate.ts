// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { isFiniteNumber } from '@schemawerk/diagram-common';
import { ENTITY_NODE, isCardinality, isRelationship } from './constants';
import { attributesOf } from './entity';
import { t } from './messages';

/** Navne sammenlignes uden forskel på store og små bogstaver (som i databaser). */
const key = (name: string) => name.trim().toLowerCase();

/**
 * Fejl: ukendte elementer, manglende position, dublerede entitetsnavne og
 * dublerede attributnavne i samme entitet. Advarsel: entitet uden primærnøgle.
 */
export function validateErDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const names = new Map<string, number>();
  doc.nodes.forEach((node, i) => {
    const path = `nodes[${i}]`;
    if (node.type !== ENTITY_NODE) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownElementType', { type: node.type }),
      });
      return;
    }
    if (!isFiniteNumber(node.data.x) || !isFiniteNumber(node.data.y))
      issues.push({ path: `${path}.data`, message: t('validation.missingPosition') });
    if (node.data.attributes !== undefined && !Array.isArray(node.data.attributes))
      issues.push({ path: `${path}.data.attributes`, message: t('validation.attributesList') });
    const name = key(node.text);
    if (names.has(name))
      issues.push({
        path: `${path}.text`,
        message: t('validation.duplicateEntity', { name: node.text }),
      });
    names.set(name, i);
    const attributes = attributesOf(node);
    const seen = new Set<string>();
    for (const a of attributes) {
      if (seen.has(key(a.name)))
        issues.push({
          path: `${path}.data.attributes`,
          message: t('validation.duplicateAttribute', { name: a.name, entity: node.text }),
        });
      seen.add(key(a.name));
    }
    if (!attributes.some((a) => a.pk))
      issues.push({
        path,
        message: t('validation.noPrimaryKey', { entity: node.text }),
        severity: 'warning',
      });
  });
  doc.edges.forEach((edge, i) => {
    const path = `edges[${i}]`;
    if (!isRelationship(edge.type)) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownRelation', { type: edge.type }),
      });
      return;
    }
    for (const end of ['sourceCardinality', 'targetCardinality'] as const) {
      if (edge.data[end] !== undefined && !isCardinality(edge.data[end]))
        issues.push({ path: `${path}.data.${end}`, message: t('validation.cardinality') });
    }
    if (edge.data.label !== undefined && typeof edge.data.label !== 'string')
      issues.push({ path: `${path}.data.label`, message: t('validation.mustBeText') });
  });
  return issues;
}
