// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import { ENTITY_NODE } from './constants';
import type { Attribute } from './entity';
import { t } from './messages';

/**
 * Navneregler: entitetsnavne er unikke i diagrammet og attributnavne i
 * entiteten (uden forskel på store og små bogstaver, som i databaser).
 */

/** Et ledigt standardnavn: "Entitet", "Entitet 2", … */
export function nextEntityName(doc: DiagramDocument, base = t('default.entityName')): string {
  const names = new Set(doc.nodes.filter((n) => n.type === ENTITY_NODE).map((n) => n.text));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** Et navn der ikke er brugt af en anden entitet (store/små bogstaver ens): ellers "navn 2" osv. */
export function uniqueEntityName(doc: DiagramDocument, wanted: string, exceptId?: string): string {
  const taken = new Set(
    doc.nodes
      .filter((n) => n.type === ENTITY_NODE && n.id !== exceptId)
      .map((n) => n.text.trim().toLowerCase()),
  );
  if (!taken.has(wanted.trim().toLowerCase())) return wanted;
  for (let i = 2; ; i++) if (!taken.has(`${wanted} ${i}`.toLowerCase())) return `${wanted} ${i}`;
}

/** Attributnavne gøres unikke i entiteten ("navn_2" osv.). */
export function uniqueAttributes(attributes: readonly Attribute[]): Attribute[] {
  const taken = new Set<string>();
  return attributes.map((a) => {
    let name = a.name;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${a.name}_${i}`;
    taken.add(name.toLowerCase());
    return name === a.name ? a : { ...a, name };
  });
}
