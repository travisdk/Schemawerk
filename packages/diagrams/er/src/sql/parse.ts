// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { isWord, nameOf, type Token } from './lexer';

/** En kolonne som læst fra CREATE TABLE. */
export interface ColumnDef {
  readonly name: string;
  readonly type: string;
  notNull: boolean;
  primaryKey: boolean;
  unique: boolean;
  default: string | null;
}

export interface ForeignKeyDef {
  readonly columns: string[];
  readonly table: string;
  readonly references: string[];
  /** Sletteadfærd som EF Core-navn (`Cascade`, `SetNull` …), eller null uden `ON DELETE`. */
  readonly onDelete: string | null;
  /** Der stod en `ON UPDATE` med en anden handling end NO ACTION (modellen kender den ikke). */
  readonly onUpdate: boolean;
}

export interface TableDef {
  readonly name: string;
  readonly columns: ColumnDef[];
  primaryKey: string[];
  readonly uniques: string[][];
  readonly foreignKeys: ForeignKeyDef[];
  /** CREATE INDEX (og `UNIQUE` på flere kolonner). */
  readonly indexes: IndexDef[];
}

export interface IndexDef {
  readonly name: string | null;
  readonly columns: string[];
  readonly unique: boolean;
  readonly filter: string | null;
}

/** Ord der afslutter en kolonnes type (og starter en kolonnebegrænsning). */
const CONSTRAINT_START = new Set([
  'NOT',
  'NULL',
  'DEFAULT',
  'PRIMARY',
  'UNIQUE',
  'REFERENCES',
  'CONSTRAINT',
  'CHECK',
  'COLLATE',
  'GENERATED',
  'ON',
]);

/** Deler tokens ved komma på øverste niveau (uden for parenteser). */
export function splitTopLevel(tokens: readonly Token[]): Token[][] {
  const parts: Token[][] = [];
  let part: Token[] = [];
  let depth = 0;
  for (const t of tokens) {
    if (t.text === '(') depth++;
    if (t.text === ')') depth--;
    if (t.text === ',' && depth === 0) {
      parts.push(part);
      part = [];
    } else part.push(t);
  }
  if (part.length > 0) parts.push(part);
  return parts;
}

/** Indholdet af den parentes der starter ved `from` (og indekset efter den). */
export function parenthesized(
  tokens: readonly Token[],
  from: number,
): { inner: Token[]; next: number } | null {
  if (tokens[from]?.text !== '(') return null;
  let depth = 0;
  for (let i = from; i < tokens.length; i++) {
    if (tokens[i]?.text === '(') depth++;
    if (tokens[i]?.text === ')') depth--;
    if (depth === 0) return { inner: tokens.slice(from + 1, i), next: i + 1 };
  }
  return { inner: tokens.slice(from + 1), next: tokens.length };
}

/** Navnelisten i en parentes, fx (a, b). */
function nameList(tokens: readonly Token[], from: number): { names: string[]; next: number } {
  const group = parenthesized(tokens, from);
  if (!group) return { names: [], next: from };
  const names = splitTopLevel(group.inner)
    .map((part) => nameOf(part[0]))
    .filter((n): n is string => n !== null);
  return { names, next: group.next };
}

/** Et (evt. skema-kvalificeret) navn fra `from`; skemaet udelades. */
export function qualifiedName(
  tokens: readonly Token[],
  from: number,
): { name: string; next: number } | null {
  let name = nameOf(tokens[from]);
  let i = from + 1;
  while (name !== null && tokens[i]?.text === '.' && nameOf(tokens[i + 1]) !== null) {
    name = nameOf(tokens[i + 1]);
    i += 2;
  }
  return name === null ? null : { name, next: i };
}

/** Kildeteksten fra første til sidste token (bevarer skrivemåden, fx i typer og standarder). */
export function sourceOf(source: string, tokens: readonly Token[]): string {
  const first = tokens[0];
  const last = tokens[tokens.length - 1];
  return first && last ? source.slice(first.start, last.end).replace(/\s+/g, ' ').trim() : '';
}

/** Navnelisten efter et nøgleord, fx `PRIMARY KEY CLUSTERED (a, b)`: den første parentes. */
function listAfter(tokens: readonly Token[], from: number): string[] {
  let at = from;
  while (tokens[at] && tokens[at]?.text !== '(') at++;
  return nameList(tokens, at).names;
}

const ACTIONS: Record<string, string> = {
  CASCADE: 'Cascade',
  'SET NULL': 'SetNull',
  'SET DEFAULT': 'SetDefault',
  RESTRICT: 'Restrict',
  'NO ACTION': 'NoAction',
};

/** `ON DELETE …` og `ON UPDATE …` fra `from`; stopper ved første token der ikke hører til dem. */
function referentialActions(
  tokens: readonly Token[],
  from: number,
): { onDelete: string | null; onUpdate: boolean; next: number } {
  let i = from;
  let onDelete: string | null = null;
  let onUpdate = false;
  while (isWord(tokens[i], 'ON')) {
    const event = tokens[i + 1]?.text.toUpperCase();
    const two = `${tokens[i + 2]?.text ?? ''} ${tokens[i + 3]?.text ?? ''}`.toUpperCase();
    const action = ACTIONS[two] === undefined ? (tokens[i + 2]?.text.toUpperCase() ?? '') : two;
    if (event !== 'DELETE' && event !== 'UPDATE') break;
    const known = ACTIONS[action];
    if (event === 'DELETE') onDelete = known ?? null;
    else onUpdate = known !== undefined && known !== 'NoAction';
    i += 2 + action.split(' ').length;
  }
  return { onDelete, onUpdate, next: i };
}

/** `REFERENCES tabel (kolonner) [ON DELETE …]` fra `at` (nøgleordet); null hvis ufuldstændig. */
function referencesAt(
  tokens: readonly Token[],
  at: number,
): {
  table: string;
  columns: string[];
  onDelete: string | null;
  onUpdate: boolean;
  next: number;
} | null {
  if (!isWord(tokens[at], 'REFERENCES')) return null;
  const target = qualifiedName(tokens, at + 1);
  if (!target) return null;
  const refs = nameList(tokens, target.next);
  const actions = referentialActions(tokens, refs.next);
  return { table: target.name, columns: refs.names, ...actions };
}

/** En tabelbegrænsning: PRIMARY KEY (…), UNIQUE (…) eller FOREIGN KEY (…) REFERENCES t (…). */
export function applyTableConstraint(table: TableDef, tokens: readonly Token[]): boolean {
  const i = isWord(tokens[0], 'CONSTRAINT') ? 2 : 0;
  const word = (offset: number) => tokens[i + offset]?.text.toUpperCase() ?? '';
  if (word(0) === 'PRIMARY' && word(1) === 'KEY') {
    table.primaryKey = listAfter(tokens, i + 2);
    return true;
  }
  if (word(0) === 'UNIQUE') {
    table.uniques.push(listAfter(tokens, i + 1));
    return true;
  }
  if (word(0) === 'FOREIGN' && word(1) === 'KEY') {
    const own = nameList(tokens, i + 2);
    const refs = referencesAt(tokens, own.next);
    if (refs)
      table.foreignKeys.push({
        columns: own.names,
        table: refs.table,
        references: refs.columns,
        onDelete: refs.onDelete,
        onUpdate: refs.onUpdate,
      });
    return refs !== null;
  }
  return ['CHECK', 'INDEX', 'KEY'].includes(word(0));
}

/** Kolonnens type: tokens indtil første begrænsning (uden for parenteser). */
function typeEnd(tokens: readonly Token[]): number {
  let depth = 0;
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (depth === 0 && t.kind === 'word' && CONSTRAINT_START.has(t.text.toUpperCase())) return i;
    if (t.text === '(') depth++;
    if (t.text === ')') depth--;
  }
  return tokens.length;
}

/** DEFAULT-værdien fra `at` (efter nøgleordet) indtil næste begrænsning. */
function defaultValue(
  source: string,
  tokens: readonly Token[],
  at: number,
): { value: string; next: number } {
  let i = at;
  let depth = 0;
  for (; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    const keyword = t.kind === 'word' && CONSTRAINT_START.has(t.text.toUpperCase());
    if (depth === 0 && keyword && i > at) break;
    if (t.text === '(') depth++;
    if (t.text === ')') depth--;
  }
  return { value: sourceOf(source, tokens.slice(at, i)), next: i };
}

interface ColumnContext {
  readonly source: string;
  readonly table: TableDef;
  readonly tokens: readonly Token[];
  readonly column: ColumnDef;
}

/** Én kolonnebegrænsning pr. nøgleord; hver returnerer indekset efter sig. */
const COLUMN_CONSTRAINTS: Record<string, (c: ColumnContext, i: number) => number> = {
  NOT: (c, i) => {
    if (isWord(c.tokens[i + 1], 'NULL')) c.column.notNull = true;
    return i + 2;
  },
  PRIMARY: (c, i) => {
    c.column.primaryKey = true;
    return i + 2;
  },
  UNIQUE: (c, i) => {
    c.column.unique = true;
    return i + 1;
  },
  DEFAULT: (c, i) => {
    const { value, next } = defaultValue(c.source, c.tokens, i + 1);
    c.column.default = value;
    return next;
  },
  REFERENCES: (c, i) => {
    const refs = referencesAt(c.tokens, i);
    if (!refs) return c.tokens.length;
    c.table.foreignKeys.push({
      columns: [c.column.name],
      table: refs.table,
      references: refs.columns,
      onDelete: refs.onDelete,
      onUpdate: refs.onUpdate,
    });
    return refs.next;
  },
  CHECK: (c, i) => parenthesized(c.tokens, i + 1)?.next ?? i + 1,
  // En løs ON DELETE/UPDATE (uden REFERENCES lige før) har ingen betydning.
  ON: (c, i) => Math.max(i + 1, referentialActions(c.tokens, i).next),
};

/** En kolonnedefinition: navn, type (indtil første begrænsning) og begrænsninger. */
export function parseColumn(
  source: string,
  table: TableDef,
  tokens: readonly Token[],
): ColumnDef | null {
  const name = nameOf(tokens[0]);
  if (name === null) return null;
  const end = typeEnd(tokens);
  const column: ColumnDef = {
    name,
    type: sourceOf(source, tokens.slice(1, end)),
    notNull: false,
    primaryKey: false,
    unique: false,
    default: null,
  };
  const context = { source, table, tokens, column };
  // Ukendte ord (CONSTRAINT-navne, NULL, COLLATE, IDENTITY-indstillinger o.l.) springes over.
  for (let i = end; i < tokens.length;) {
    const handler = COLUMN_CONSTRAINTS[tokens[i]?.text.toUpperCase() ?? ''];
    i = handler && tokens[i]?.kind === 'word' ? handler(context, i) : i + 1;
  }
  return column;
}
