// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ValidationIssue } from '@schemawerk/core';
import { t } from './messages';
import { isZone, zoneOf } from './model';

/** Der er ingen regler for, hvad der må forbindes; kun zonehenvisningerne kontrolleres. */
export function validateArchitecture(doc: DiagramDocument): ValidationIssue[] {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const issues: ValidationIssue[] = [];
  doc.nodes.forEach((node, i) => {
    const zone = zoneOf(node);
    if (!zone) return;
    const seen = new Set([node.id]);
    for (let id: string | null = zone; id;) {
      const next = byId.get(id);
      if (!isZone(next) || !next) {
        issues.push({
          path: `nodes[${i}].data.zone`,
          message: t('validation.unknownZone', { id }),
          severity: 'warning',
        });
        return;
      }
      if (seen.has(id)) {
        issues.push({
          path: `nodes[${i}].data.zone`,
          message: t('validation.zoneCycle'),
          severity: 'warning',
        });
        return;
      }
      seen.add(id);
      id = zoneOf(next);
    }
  });
  return issues;
}
