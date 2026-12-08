// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportResult } from '@schemawerk/core';
import type { Cardinality } from '../constants';
import { emptyAttribute, type Attribute } from '../entity';
import { t } from '../messages';
import { modelToDocument, type ModelRelation } from '../model';
import { DIALECT_NAMES, detectDialect } from './dialect';
import { isCreateIndex, parseCreateIndex } from './index-parse';
import { isWord, lex, type Token } from './lexer';
import {
  applyTableConstraint,
  parenthesized,
  parseColumn,
  qualifiedName,
  splitTopLevel,
  type IndexDef,
  type TableDef,
} from './parse';

/**
 * Læser SQL DDL: CREATE TABLE, ALTER TABLE … ADD [CONSTRAINT …]
 * PRIMARY KEY/UNIQUE/FOREIGN KEY (med ON DELETE) og CREATE [UNIQUE] INDEX (med WHERE). Alt andet
 * (INSERT, kommentarer, GO …) springes over med en advarsel. Dialekten genkendes ud
 * fra kendetegn og står i titlen; parseren læser alle tre dialekters
 * citering ("x", [x], `x`).
 */

const lower = (s: string) => s.toLowerCase();

function createTable(
  source: string,
  tokens: readonly Token[],
  warnings: string[],
): TableDef | null {
  let i = 2;
  if (isWord(tokens[i], 'IF') && isWord(tokens[i + 1], 'NOT') && isWord(tokens[i + 2], 'EXISTS'))
    i += 3;
  const name = qualifiedName(tokens, i);
  const body = name && parenthesized(tokens, name.next);
  if (!name || !body) return null;
  const table: TableDef = {
    name: name.name,
    columns: [],
    primaryKey: [],
    uniques: [],
    foreignKeys: [],
    indexes: [],
  };
  for (const part of splitTopLevel(body.inner)) {
    if (part.length === 0) continue;
    if (applyTableConstraint(table, part)) continue;
    const column = parseColumn(source, table, part);
    if (column) table.columns.push(column);
    else warnings.push(t('import.sqlSkippedPart', { table: table.name }));
  }
  return table;
}

function alterTable(tables: Map<string, TableDef>, tokens: readonly Token[]): boolean {
  const target = qualifiedName(tokens, 2);
  if (!target || !isWord(tokens[target.next], 'ADD')) return false;
  const table = tables.get(lower(target.name));
  return table ? applyTableConstraint(table, tokens.slice(target.next + 1)) : false;
}

function createIndex(
  source: string,
  tokens: readonly Token[],
  tables: Map<string, TableDef>,
  warnings: string[],
): void {
  const parsed = parseCreateIndex(source, tokens);
  const table = parsed && tables.get(lower(parsed.table));
  if (!parsed) warnings.push(t('import.sqlBadStatement', { start: snippet(tokens) }));
  else if (!table) warnings.push(t('import.sqlIndexUnknownTable', { table: parsed.table }));
  else if (!parsed.index) warnings.push(t('import.sqlIndexExpression', { table: parsed.table }));
  else table.indexes.push(parsed.index);
}

/** Indekserne i en tabel: CREATE INDEX og unikke begrænsninger over flere kolonner. */
function indexesOf(table: TableDef): IndexDef[] {
  const composite = table.uniques
    .filter((u) => u.length > 1)
    .map((columns) => ({ name: null, columns, unique: true, filter: null }));
  return [...composite, ...table.indexes];
}

function attributesOf(table: TableDef): Attribute[] {
  const pk = new Set(
    (table.primaryKey.length > 0
      ? table.primaryKey
      : table.columns.filter((c) => c.primaryKey).map((c) => c.name)
    ).map(lower),
  );
  const unique = new Set(table.uniques.filter((u) => u.length === 1).map((u) => lower(u[0] ?? '')));
  const fk = new Set(table.foreignKeys.flatMap((f) => f.columns.map(lower)));
  return table.columns.map((c) => {
    const isPk = pk.has(lower(c.name));
    return {
      ...emptyAttribute(c.name, c.type),
      pk: isPk,
      fk: fk.has(lower(c.name)),
      unique: !isPk && (c.unique || unique.has(lower(c.name))),
      nullable: !isPk && !c.notNull,
      default: c.default,
    };
  });
}

/**
 * Kardinaliteter ud fra fremmednøglen: er den unik (eller hele barnets
 * primærnøgle), har barnet højst én; ellers mange. Kan den være NULL, er
 * forælderen valgfri. Er den en del af barnets primærnøgle, er relationen
 * identificerende.
 */
function relationOf(
  table: TableDef,
  attributes: readonly Attribute[],
  fk: TableDef['foreignKeys'][number],
): ModelRelation {
  const cols = new Set(fk.columns.map(lower));
  const own = attributes.filter((a) => cols.has(lower(a.name)));
  const keys = attributes.filter((a) => a.pk).map((a) => lower(a.name));
  const isWholeKey = keys.length === cols.size && keys.every((k) => cols.has(k));
  const unique =
    isWholeKey ||
    (own.length === 1 && own[0]?.unique === true) ||
    table.uniques.some((u) => u.length === cols.size && u.every((c) => cols.has(lower(c))));
  const child: Cardinality = unique ? 'zero-or-one' : 'zero-or-more';
  const parent: Cardinality = own.some((a) => a.nullable) ? 'zero-or-one' : 'one';
  return {
    source: table.name,
    target: fk.table,
    sourceCardinality: child,
    targetCardinality: parent,
    identifying: own.length > 0 && own.every((a) => a.pk),
    label: '',
    ...(fk.onDelete ? { onDelete: fk.onDelete } : {}),
    foreignKey: { side: 'source', columns: fk.columns, references: fk.references },
  };
}

export function fromSql(text: string): ImportResult {
  const { statements, comments, batchSeparators } = lex(text);
  const warnings: string[] = [];
  const tables = new Map<string, TableDef>();
  for (const tokens of statements) {
    const head = tokens
      .slice(0, 2)
      .map((x) => x.text.toUpperCase())
      .join(' ');
    if (head === 'CREATE TABLE') {
      const table = createTable(text, tokens, warnings);
      if (!table) warnings.push(t('import.sqlBadStatement', { start: snippet(tokens) }));
      else if (tables.has(lower(table.name)))
        warnings.push(t('import.sqlDuplicateTable', { table: table.name }));
      else tables.set(lower(table.name), table);
    } else if (head === 'ALTER TABLE' && alterTable(tables, tokens)) {
      continue;
    } else if (isCreateIndex(tokens)) {
      createIndex(text, tokens, tables, warnings);
    } else warnings.push(t('import.sqlIgnored', { start: snippet(tokens) }));
  }
  if (comments > 0) warnings.push(t('import.sqlComments', { count: comments }));
  if (batchSeparators > 0) warnings.push(t('import.sqlBatches', { count: batchSeparators }));
  if (tables.size === 0) throw new Error(t('import.sqlNoTables'));
  const entities = [...tables.values()].map((table) => ({
    name: table.name,
    attributes: attributesOf(table),
    indexes: indexesOf(table),
  }));
  const relations = [...tables.values()].flatMap((table, i) => {
    const attributes = entities[i]?.attributes ?? [];
    return table.foreignKeys.flatMap((fk) => {
      if (tables.has(lower(fk.table))) return [relationOf(table, attributes, fk)];
      warnings.push(t('import.sqlUnknownTable', { table: fk.table }));
      return [];
    });
  });
  const updates = [...tables.values()]
    .flatMap((table) => table.foreignKeys)
    .filter((f) => f.onUpdate);
  if (updates.length > 0) warnings.push(t('import.sqlOnUpdate', { count: updates.length }));
  const dialect = detectDialect(text);
  const title = dialect ? `${t('sql.title')} (${DIALECT_NAMES[dialect]})` : t('sql.title');
  return { document: modelToDocument({ title, entities, relations }), warnings };
}

const snippet = (tokens: readonly Token[]) =>
  tokens
    .slice(0, 4)
    .map((x) => x.text)
    .join(' ');
