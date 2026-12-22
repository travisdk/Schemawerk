// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import { sequenceStructure } from './structure';

/** Hvor en ny besked skal ind, når en besked eller ramme er valgt. */
export function insertionPoint(
  doc: DiagramDocument,
  selection: string | null,
): { after: string | null; container: string | null } {
  const s = sequenceStructure(doc);
  if (!selection) return { after: null, container: null };
  if (s.rowOf.has(selection))
    return { after: selection, container: s.containerOf.get(selection) ?? null };
  if (s.fragmentOf.has(selection)) {
    // En valgt ramme: sidst i dens sidste gren; en valgt gren: sidst i grenen.
    const container =
      s.fragmentOf.get(selection) === selection
        ? ((s.operands.get(selection) ?? []).at(-1) ?? selection)
        : selection;
    const owner = s.fragmentOf.get(container) as string;
    const rows = s.containerRows.get(container) ?? s.fragmentRows.get(owner) ?? [];
    const last = rows.at(-1);
    return { after: last !== undefined ? (s.messages[last]?.id ?? null) : null, container };
  }
  return { after: null, container: null };
}
