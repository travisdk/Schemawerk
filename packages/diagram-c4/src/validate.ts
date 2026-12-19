// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { t } from './messages';
import { byIdOf, isBoundary, ownerOf } from './model';

/** Grænser og ejere skal pege på noget, der findes, og en grænse må ikke ligge i sig selv. */
export function validateC4(doc: DiagramDocument): ValidationIssue[] {
  const byId = byIdOf(doc);
  const issues: ValidationIssue[] = [];
  doc.nodes.forEach((node, i) => {
    const zone = typeof node.data.zone === 'string' ? node.data.zone : null;
    if (zone) {
      const seen = new Set([node.id]);
      let next: string | null = zone;
      while (next) {
        const parent = byId.get(next);
        if (!isBoundary(parent)) {
          issues.push(
            warning(`nodes[${i}].data.zone`, t('validation.unknownBoundary', { id: next })),
          );
          break;
        }
        if (seen.has(next)) {
          issues.push(warning(`nodes[${i}].data.zone`, t('validation.boundaryCycle')));
          break;
        }
        seen.add(next);
        next = typeof parent?.data.zone === 'string' ? parent.data.zone : null;
      }
    }
    const owner = ownerOf(node);
    if (owner && !byId.has(owner))
      issues.push(
        warning(`nodes[${i}].data.owner`, t('validation.unknownBoundary', { id: owner })),
      );
  });
  return issues;
}

const warning = (path: string, message: string): ValidationIssue => ({
  path,
  message,
  severity: 'warning',
});
