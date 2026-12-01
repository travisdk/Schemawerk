// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * En lille parser for typeudtryk som tekst (`List<Item>?`, `Item[]`, `Dictionary<string, int>`),
 * der bruges af begge sprog: den deler et udtryk i navn, argumenter og nullable/array-markeringer.
 */
export interface TypeExpr {
  /** Grundnavnet uden generics, `?` og `[]` (uden navnerum: `System.String` → `String`). */
  readonly name: string;
  readonly args: readonly TypeExpr[];
  readonly nullable: boolean;
  /** Antal `[]` i enden. */
  readonly arrays: number;
  /** Udtrykket som tekst, normaliseret (`string | null` → `string?`). */
  readonly text: string;
}

function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '<' || ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === '>' || ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Fjerner `| null` og `| undefined` fra en union; giver resten og om noget blev fjernet. */
function stripNullish(text: string): { rest: string; nullable: boolean } {
  const parts = splitTop(text, '|');
  const kept = parts.filter((p) => p !== 'null' && p !== 'undefined');
  return { rest: kept.join(' | '), nullable: kept.length !== parts.length };
}

function build(
  name: string,
  args: readonly TypeExpr[],
  nullable: boolean,
  arrays: number,
): TypeExpr {
  const head = args.length > 0 ? `${name}<${args.map((a) => a.text).join(', ')}>` : name;
  return {
    name,
    args,
    nullable,
    arrays,
    text: `${head}${'[]'.repeat(arrays)}${nullable ? '?' : ''}`,
  };
}

export function parseTypeExpr(input: string): TypeExpr {
  const union = stripNullish(input.trim());
  let nullable = union.nullable;
  let text = union.rest;
  while (text.endsWith('?')) {
    nullable = true;
    text = text.slice(0, -1).trim();
  }
  let arrays = 0;
  while (text.endsWith('[]')) {
    arrays++;
    text = text.slice(0, -2).trim();
  }
  if (text.startsWith('(') && text.endsWith(')')) {
    const inner = parseTypeExpr(text.slice(1, -1));
    return build(inner.name, inner.args, nullable || inner.nullable, arrays + inner.arrays);
  }
  const open = text.indexOf('<');
  const generic = open > 0 && text.endsWith('>');
  const head = generic ? text.slice(0, open) : text;
  const args = generic ? splitTop(text.slice(open + 1, -1), ',').map(parseTypeExpr) : [];
  return build(head.split('.').pop() ?? head, args, nullable, arrays);
}

const COLLECTIONS = new Set([
  'List',
  'IList',
  'ICollection',
  'IEnumerable',
  'IReadOnlyList',
  'IReadOnlyCollection',
  'HashSet',
  'ISet',
  'IReadOnlySet',
  'Collection',
  'ObservableCollection',
  'ReadOnlyCollection',
  'Array',
  'ReadonlyArray',
  'Set',
  'ReadonlySet',
  'Queue',
  'Stack',
  'LinkedList',
  'ImmutableList',
  'ImmutableArray',
  'IAsyncEnumerable',
  'SortedSet',
]);

/** Elementtypen hvis udtrykket er en samling eller et array; ellers null. */
export function elementOf(type: TypeExpr): TypeExpr | null {
  const [only] = type.args;
  if (type.arrays > 0) return build(type.name, type.args, false, type.arrays - 1);
  if (COLLECTIONS.has(type.name) && type.args.length === 1 && only) return only;
  return null;
}

/** Typen uden `?`. */
export const unwrapNullable = (type: TypeExpr): TypeExpr =>
  build(type.name, type.args, false, type.arrays);

/** `T | null` og `T | undefined` skrives som `T?`; andre unioner bevares som de står. */
export function normalizeNullable(text: string): string {
  const parts = splitTop(text, '|');
  const kept = parts.filter((p) => p !== 'null' && p !== 'undefined');
  const [only] = kept;
  if (kept.length === 1 && only && kept.length < parts.length)
    return only.endsWith('?') ? only : `${only}?`;
  return text;
}
