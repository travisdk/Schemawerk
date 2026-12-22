// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { isWord, nameOf, type Token } from './lexer';
import { parenthesized, qualifiedName, sourceOf, splitTopLevel, type IndexDef } from './parse';

/** Ord foran INDEX i CREATE [UNIQUE] [CLUSTERED|NONCLUSTERED] INDEX. */
const MODIFIERS = new Set(['UNIQUE', 'CLUSTERED', 'NONCLUSTERED']);

export interface ParsedIndex {
  readonly table: string;
  /** null når kolonnelisten indeholder udtryk (`lower(name)`), som modellen ikke kan vise. */
  readonly index: IndexDef | null;
}

export const isCreateIndex = (tokens: readonly Token[]): boolean => {
  if (!isWord(tokens[0], 'CREATE')) return false;
  for (let i = 1; i < 4; i++) {
    if (isWord(tokens[i], 'INDEX')) return true;
    if (!MODIFIERS.has(tokens[i]?.text.toUpperCase() ?? '')) return false;
  }
  return false;
};

/** Kolonnenavnet i en indekspart (`name DESC`), eller null for et udtryk. */
function columnOf(part: readonly Token[]): string | null {
  const first = nameOf(part[0]);
  if (first === null || part[1]?.text === '(' || part[1]?.text === '.') return null;
  return first;
}

/** Filteret efter WHERE, uden en afsluttende `WITH (…)` (SQL Server). */
function filterAfter(source: string, tokens: readonly Token[], from: number): string | null {
  const at = tokens.findIndex((t, i) => i >= from && isWord(t, 'WHERE'));
  if (at < 0) return null;
  let end = tokens.length;
  for (let i = at + 1; i < tokens.length; i++)
    if (isWord(tokens[i], 'WITH') && tokens[i + 1]?.text === '(') end = i;
  return sourceOf(source, tokens.slice(at + 1, end)) || null;
}

/** `CREATE [UNIQUE] INDEX [IF NOT EXISTS] navn ON tabel [USING m] (kolonner) [INCLUDE (…)] [WHERE …]`. */
export function parseCreateIndex(source: string, tokens: readonly Token[]): ParsedIndex | null {
  let i = 1;
  let unique = false;
  while (MODIFIERS.has(tokens[i]?.text.toUpperCase() ?? '')) {
    if (isWord(tokens[i], 'UNIQUE')) unique = true;
    i++;
  }
  i++;
  if (isWord(tokens[i], 'CONCURRENTLY')) i++;
  if (isWord(tokens[i], 'IF') && isWord(tokens[i + 1], 'NOT') && isWord(tokens[i + 2], 'EXISTS'))
    i += 3;
  const name = isWord(tokens[i], 'ON') ? null : qualifiedName(tokens, i);
  if (name) i = name.next;
  if (!isWord(tokens[i], 'ON')) return null;
  const table = qualifiedName(tokens, i + 1);
  if (!table) return null;
  i = table.next;
  if (isWord(tokens[i], 'USING')) i += 2;
  const list = parenthesized(tokens, i);
  if (!list) return null;
  const columns = splitTopLevel(list.inner).map(columnOf);
  if (columns.length === 0 || columns.some((c) => c === null))
    return { table: table.name, index: null };
  return {
    table: table.name,
    index: {
      name: name?.name ?? null,
      columns: columns as string[],
      unique,
      filter: filterAfter(source, tokens, list.next),
    },
  };
}
