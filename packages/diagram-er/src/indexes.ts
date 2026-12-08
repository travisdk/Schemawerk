// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode, JsonObject, JsonValue } from '@schemawerk/core';
import type { Attribute } from './entity';

/**
 * Et indeks på en tabel (CREATE INDEX, EF Core `HasIndex`): kolonnerne i rækkefølge, om det er unikt, og et
 * eventuelt filter (`WHERE …`, som skrevet). Et unikt indeks på én kolonne uden filter er i stedet kolonnens
 * UQ-mærke; det samles i `splitIndexes`. Indekserne ligger i `node.data.indexes`.
 */
export interface EntityIndex {
  readonly name: string | null;
  readonly columns: readonly string[];
  readonly unique: boolean;
  readonly filter: string | null;
}

const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);

function readIndex(value: unknown): EntityIndex | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  const columns = Array.isArray(o.columns) ? o.columns.filter((c) => typeof c === 'string') : [];
  if (columns.length === 0) return null;
  return { name: text(o.name), columns, unique: o.unique === true, filter: text(o.filter) };
}

export function indexesOf(node: DiagramNode): EntityIndex[] {
  const list = node.data.indexes;
  return Array.isArray(list) ? list.map(readIndex).filter((i): i is EntityIndex => i !== null) : [];
}

/** Indekset som JSON til dokumentet: kun felter der afviger fra standard. */
export function indexJson(i: EntityIndex): JsonObject {
  const result: Record<string, JsonValue> = { columns: [...i.columns] };
  if (i.name !== null) result.name = i.name;
  if (i.unique) result.unique = true;
  if (i.filter !== null) result.filter = i.filter;
  return result;
}

/** Teksten i diagrammet og i Mermaid/PlantUML: `UQ IX_Navn (A, B) WHERE filter`. */
export function formatIndex(i: EntityIndex): string {
  const head = [i.unique ? 'UQ' : 'IX', i.name ?? ''].filter(Boolean).join(' ');
  return `${head} (${i.columns.join(', ')})${i.filter ? ` WHERE ${i.filter}` : ''}`;
}

const sameColumns = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i]?.toLowerCase());

/**
 * Deler indekserne: et unikt indeks på én kolonne uden filter bliver kolonnens UQ-mærke, resten bliver
 * stående (uden dubletter af samme kolonner, unikhed og filter).
 */
export function splitIndexes(
  attributes: readonly Attribute[],
  indexes: readonly EntityIndex[],
): { attributes: Attribute[]; indexes: EntityIndex[] } {
  const marked = new Set<string>();
  const kept: EntityIndex[] = [];
  for (const i of indexes) {
    const [only] = i.columns;
    if (i.unique && !i.filter && i.columns.length === 1 && only) marked.add(only.toLowerCase());
    else if (
      !kept.some(
        (k) => sameColumns(k.columns, i.columns) && k.unique === i.unique && k.filter === i.filter,
      )
    )
      kept.push(i);
  }
  return {
    attributes: attributes.map((a) =>
      marked.has(a.name.toLowerCase()) && !a.pk ? { ...a, unique: true } : a,
    ),
    indexes: kept,
  };
}

const INDEX_LINE =
  /^(?:%%\s*)?(unique\s+|uq\s+)?(?:index|ix)\b\s*(.*?)\s*\(([^)]*)\)(?:\s+where\s+(.+))?$/i;

/** Læser en indekslinje fra Mermaid (`%% unique index Navn (A, B) where …`) eller PlantUML; ellers null. */
export function parseIndexLine(line: string): EntityIndex | null {
  const m = INDEX_LINE.exec(line.trim());
  const columns = (m?.[3] ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  if (!m || columns.length === 0) return null;
  return {
    name: m[2]?.trim() || null,
    columns,
    unique: Boolean(m[1]),
    filter: m[4]?.trim() || null,
  };
}

/** Linjen i Mermaid/PlantUML: `unique index Navn (A, B) where filter`. */
export function indexLine(i: EntityIndex): string {
  return `${i.unique ? 'unique ' : ''}index${i.name ? ` ${i.name}` : ''} (${i.columns.join(', ')})${i.filter ? ` where ${i.filter}` : ''}`;
}
