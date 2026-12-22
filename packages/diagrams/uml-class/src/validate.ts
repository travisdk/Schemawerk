// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { isFiniteNumber } from '@schemawerk/diagram-common';
import { CLASS_NODE, NOTE_LINK, NOTE_NODE, relationOf } from './constants';
import { t } from './messages';

const isStringArray = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');

export function validateClassDiagram(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const typeOf = new Map(doc.nodes.map((n) => [n.id, n.type]));
  doc.nodes.forEach((node, i) => {
    const path = `nodes[${i}]`;
    if (node.type !== CLASS_NODE && node.type !== NOTE_NODE) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownElementType', { type: node.type }),
      });
    }
    if (!isFiniteNumber(node.data.x) || !isFiniteNumber(node.data.y)) {
      issues.push({ path: `${path}.data`, message: t('validation.missingPosition') });
    }
    if (node.type === CLASS_NODE) {
      for (const key of ['attributes', 'operations'] as const) {
        if (node.data[key] !== undefined && !isStringArray(node.data[key])) {
          issues.push({ path: `${path}.data.${key}`, message: t('validation.mustBeTextList') });
        }
      }
      if (node.data.stereotype !== undefined && typeof node.data.stereotype !== 'string') {
        issues.push({ path: `${path}.data.stereotype`, message: t('validation.mustBeText') });
      }
    }
  });
  doc.edges.forEach((edge, i) => {
    const path = `edges[${i}]`;
    if (!relationOf(edge.type)) {
      issues.push({
        path: `${path}.type`,
        message: t('validation.unknownRelation', { type: edge.type }),
      });
      return;
    }
    const notes = [typeOf.get(edge.source), typeOf.get(edge.target)].filter(
      (t) => t === NOTE_NODE,
    ).length;
    if (edge.type === NOTE_LINK && notes !== 1) {
      issues.push({ path, message: t('validation.noteLink') });
    }
    if (edge.type !== NOTE_LINK && notes > 0) {
      issues.push({ path, message: t('validation.noNotes') });
    }
    for (const key of ['label', 'sourceLabel', 'targetLabel']) {
      if (edge.data[key] !== undefined && typeof edge.data[key] !== 'string') {
        issues.push({ path: `${path}.data.${key}`, message: t('validation.mustBeText') });
      }
    }
  });
  return issues;
}
