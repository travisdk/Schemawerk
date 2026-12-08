// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeAttribute, CodeMember, CodeType, FluentCall } from './model';
import { elementOf, parseTypeExpr, unwrapNullable } from './type-text';

/** C#-typer og deres kolonnetype i ER-diagrammet. */
const COLUMN_TYPES: Record<string, string> = {
  int: 'int',
  Int32: 'int',
  long: 'bigint',
  Int64: 'bigint',
  short: 'smallint',
  Int16: 'smallint',
  byte: 'tinyint',
  sbyte: 'tinyint',
  ushort: 'smallint',
  uint: 'bigint',
  ulong: 'decimal',
  Byte: 'tinyint',
  BigInteger: 'decimal',
  bool: 'boolean',
  Boolean: 'boolean',
  decimal: 'decimal',
  Decimal: 'decimal',
  double: 'double',
  Double: 'double',
  float: 'float',
  Single: 'float',
  DateTime: 'datetime',
  DateTimeOffset: 'datetime',
  DateOnly: 'date',
  TimeOnly: 'time',
  TimeSpan: 'time',
  Guid: 'uuid',
  char: 'char',
  object: 'blob',
};

const VALUE_TYPES = new Set(Object.keys(COLUMN_TYPES).filter((k) => k !== 'object'));

/** Noget man kan spørge om et navn findes i (et sæt eller et kort). */
export interface Known {
  has(name: string): boolean;
}

export const attr = (m: { readonly attributes: readonly CodeAttribute[] }, name: string) =>
  m.attributes.find((a) => a.name === name || a.name === `${name}Attribute`);
export const callArg = (call: FluentCall) => call.args[0];

/** Kolonnetypen for en C#-type; `maxLength` giver varchar(n). */
export function columnType(type: string, maxLength: number | null, enums: Known): string {
  const expr = unwrapNullable(parseTypeExpr(type));
  if (expr.name === 'byte' && expr.arrays === 1) return 'blob';
  if (expr.name === 'string' || expr.name === 'String')
    return maxLength ? `varchar(${maxLength})` : 'text';
  if (enums.has(expr.name)) return 'int';
  return COLUMN_TYPES[expr.name] ?? expr.name.toLowerCase();
}

/** Er typen en værdi (kan aldrig være null uden `?`)? Referencetyper er påkrævede under nullable reference types. */
export const isValueType = (type: string, enums: Known) => {
  const expr = parseTypeExpr(type);
  return expr.arrays === 0 && (VALUE_TYPES.has(expr.name) || enums.has(expr.name));
};

/** Elementtypen hvis medlemmet er en samling, ellers selve typen. */
export const targetName = (m: CodeMember) => {
  const expr = unwrapNullable(parseTypeExpr(m.type));
  return { name: (elementOf(expr) ?? expr).name, collection: elementOf(expr) !== null };
};

export const isDbContext = (
  t: CodeType,
  byName: ReadonlyMap<string, CodeType>,
  seen = new Set<string>(),
): boolean => {
  if (seen.has(t.name)) return false;
  seen.add(t.name);
  return t.bases.some((b) => {
    const name = parseTypeExpr(b).name;
    if (name === 'DbContext' || (name.endsWith('DbContext') && !byName.has(name))) return true;
    const parent = byName.get(name);
    return parent ? isDbContext(parent, byName, seen) : false;
  });
};
