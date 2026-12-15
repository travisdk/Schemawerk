// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';
import { attributesOf } from './entity';

const norm = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Kolonnerne i `child` der peger på `parent`s primærnøgle, ud fra navnet: `customer_id`, `customerId`
 * og `CustomerId` svarer til Customer(id). Kolonner knyttet til en anden relation tæller ikke med.
 */
export function guessForeignKey(
  child: DiagramNode,
  parent: DiagramNode,
  edgeId: string,
): { columns: string[]; references: string[] } | null {
  const base = norm(parent.text);
  const keys = attributesOf(parent).filter((a) => a.pk);
  if (base === '' || keys.length === 0) return null;
  const columns: string[] = [];
  for (const key of keys) {
    const hit = attributesOf(child).find(
      (a) =>
        norm(a.name) === base + norm(key.name) && (a.relation === null || a.relation === edgeId),
    );
    if (!hit) return null;
    columns.push(hit.name);
  }
  return { columns, references: keys.map((k) => k.name) };
}
