// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SequenceStructure } from './structure';

/** Rammer der begynder ved hver række (yderst først) og slutter ved hver række (inderst først). */
export function frameEvents(s: SequenceStructure) {
  const opening = new Map<number, string[]>();
  const closing = new Map<number, string[]>();
  const depth = (container: string) => s.depthOf.get(s.fragmentOf.get(container) ?? '') ?? 0;
  const add = (map: Map<number, string[]>, row: number | undefined, id: string) => {
    if (row !== undefined) map.set(row, [...(map.get(row) ?? []), id]);
  };
  for (const f of s.fragments) {
    const rows = s.fragmentRows.get(f.id);
    if (!rows?.length) continue;
    add(opening, rows[0], f.id);
    add(closing, rows.at(-1), f.id);
    for (const o of (s.operands.get(f.id) ?? []).slice(1))
      add(opening, s.containerRows.get(o)?.[0], o);
  }
  for (const list of opening.values()) list.sort((a, b) => depth(a) - depth(b));
  for (const list of closing.values()) list.sort((a, b) => depth(b) - depth(a));
  return { opening, closing };
}
