// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { columnType } from './efcore-types';

/**
 * Oversættelse fra ER-datatyper til C#-typer. Ligger en datatype ikke på den almindelige form, bliver
 * den gemt i `[Column(TypeName = …)]`, så kodeimporten læser præcis den samme type tilbage.
 */

export interface ColumnMapping {
  /** C#-typen uden `?` (og uden nullable-markering). */
  readonly cs: string;
  readonly maxLength: number | null;
  /** Den oprindelige datatype, hvis den ikke kan udtrykkes med C#-typen alene. */
  readonly typeName: string | null;
}

const SIMPLE: Record<string, string> = {
  int: 'int',
  integer: 'int',
  bigint: 'long',
  smallint: 'short',
  tinyint: 'byte',
  boolean: 'bool',
  bool: 'bool',
  decimal: 'decimal',
  numeric: 'decimal',
  double: 'double',
  float: 'float',
  real: 'float',
  datetime: 'DateTime',
  datetime2: 'DateTime',
  timestamp: 'DateTime',
  date: 'DateOnly',
  time: 'TimeSpan',
  uuid: 'Guid',
  uniqueidentifier: 'Guid',
  guid: 'Guid',
  text: 'string',
  clob: 'string',
  char: 'char',
  blob: 'byte[]',
  bytea: 'byte[]',
  varbinary: 'byte[]',
};

export function columnMapping(type: string): ColumnMapping {
  const trimmed = type.trim();
  const lower = trimmed.toLowerCase();
  const sized = /^(n?varchar|n?char)\((\d+)\)$/.exec(lower);
  const base = lower.replace(/\(.*$/, '').trim();
  let mapping: ColumnMapping;
  if (sized) {
    mapping = { cs: 'string', maxLength: Number(sized[2]), typeName: null };
  } else if (SIMPLE[lower]) {
    mapping = { cs: SIMPLE[lower], maxLength: null, typeName: null };
  } else if (SIMPLE[base]) {
    // Datatyper med parametre (decimal(10,2)) får C#-typen for grundtypen og gemmes som TypeName.
    mapping = { cs: SIMPLE[base], maxLength: null, typeName: null };
  } else {
    mapping = { cs: 'string', maxLength: null, typeName: null };
  }
  const candidate = columnType(mapping.cs, mapping.maxLength, new Set());
  return candidate === trimmed || trimmed === '' ? mapping : { ...mapping, typeName: trimmed };
}
