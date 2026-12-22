// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import { classSpecOf } from './class-text';
import { CLASS_NODE } from './constants';

/** Typer der altid kendes: primitive typer og almindelige typer i C# og TypeScript. */
const BUILT_IN = [
  'string',
  'int',
  'long',
  'short',
  'byte',
  'sbyte',
  'bool',
  'boolean',
  'double',
  'float',
  'decimal',
  'char',
  'void',
  'object',
  'Object',
  'any',
  'number',
  'bigint',
  'symbol',
  'unknown',
  'never',
  'null',
  'undefined',
  'Guid',
  'DateTime',
  'DateTimeOffset',
  'DateOnly',
  'TimeOnly',
  'TimeSpan',
  'Date',
  'Uuid',
];

/** Samlinger og generiske wrappere; deres typeparametre tjekkes hver for sig. */
const COLLECTIONS = [
  'List',
  'IList',
  'IEnumerable',
  'ICollection',
  'IReadOnlyList',
  'IReadOnlyCollection',
  'Dictionary',
  'IDictionary',
  'HashSet',
  'Queue',
  'Stack',
  'KeyValuePair',
  'Set',
  'Map',
  'Array',
  'Promise',
  'Record',
  'ReadOnlyCollection',
];

const KNOWN_NAMES = new Set([...BUILT_IN, ...COLLECTIONS]);

/** Eksempler der vises i formularen. */
export const CLASS_TYPE_EXAMPLES = [
  'string',
  'int',
  'bool',
  'DateTime',
  'Guid',
  'List<T>',
] as const;

/** Typeudtrykket i en attributlinje: `- name: List<Order>?` giver `List<Order>?`. */
export function typeOfLine(line: string): string {
  const colon = line.indexOf(':');
  if (colon < 0) return '';
  return (line.slice(colon + 1).split('=')[0] ?? '').trim();
}

/**
 * De typer i attributlinjerne der ikke kendes: hverken primitive, samlinger eller typer i diagrammet.
 * Et udtryk med tegn der ikke hører til en type (fx et kolon til sidst) rapporteres hele.
 */
export function unknownClassTypes(lines: readonly string[], known: ReadonlySet<string>): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    const type = typeOfLine(line);
    if (!type) continue;
    if (!/^[\w<>,\s.[\]?]*$/.test(type)) {
      found.add(type);
      continue;
    }
    for (const name of type.match(/[A-Za-z_]\w*/g) ?? []) {
      if (!KNOWN_NAMES.has(name) && !known.has(name)) found.add(name);
    }
  }
  return [...found];
}

/** Navnene på klasser, interfaces og enums i diagrammet, uden typeparametre (`Repo<T>` giver `Repo`). */
export function classTypeNames(doc: DiagramDocument): string[] {
  return doc.nodes
    .filter((n) => n.type === CLASS_NODE)
    .map((n) => classSpecOf(n).name.split('<')[0]?.trim() ?? '')
    .filter(Boolean);
}
