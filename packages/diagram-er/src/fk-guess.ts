// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';
import { attributesOf } from './entity';

const norm = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Entitetsnavnet som det står, og i ental, hvis det ser ud til at være flertal (Customers → customer). */
function baseNames(name: string): string[] {
  const base = norm(name);
  if (base.endsWith('ies') && base.length > 4) return [base, `${base.slice(0, -3)}y`];
  if (base.endsWith('s') && !base.endsWith('ss') && base.length > 2)
    return [base, base.slice(0, -1)];
  return [base];
}

/**
 * Kolonnerne i `child` der peger på `parent`s primærnøgle, ud fra navnet: `customer_id`, `customerId`
 * og `CustomerId` svarer til Customer(id). Kolonner knyttet til en anden relation tæller ikke med.
 */
export function guessForeignKey(
  child: DiagramNode,
  parent: DiagramNode,
  edgeId: string,
): { columns: string[]; references: string[] } | null {
  const bases = baseNames(parent.text);
  const keys = attributesOf(parent).filter((a) => a.pk);
  if (bases[0] === '' || keys.length === 0) return null;
  const columns: string[] = [];
  for (const key of keys) {
    const hit = attributesOf(child).find(
      (a) =>
        bases.some((base) => norm(a.name) === base + norm(key.name)) &&
        (a.relation === null || a.relation === edgeId),
    );
    if (!hit) return null;
    columns.push(hit.name);
  }
  return { columns, references: keys.map((k) => k.name) };
}
