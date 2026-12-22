// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { lookupDataType } from '@schemawerk/diagram-er';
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

export function columnMapping(type: string): ColumnMapping {
  const trimmed = type.trim();
  const lower = trimmed.toLowerCase();
  // `string` er en generel type: en almindelig string-property, længden som SQL-eksporten (VARCHAR(255)).
  if (lower === 'string') return { cs: 'string', maxLength: 255, typeName: null };
  const sized = /^(n?varchar|n?char)\((\d+)\)$/.exec(lower);
  // En størrelse (varchar(100)) giver længden, og den konkrete type gemmes også som TypeName.
  if (sized) return { cs: 'string', maxLength: Number(sized[2]), typeName: trimmed };
  // Datatyper med parametre (decimal(10,2)) får C#-typen for grundtypen og gemmes som TypeName.
  const mapping: ColumnMapping = {
    cs: lookupDataType(trimmed)?.cs ?? 'string',
    maxLength: null,
    typeName: null,
  };
  const candidate = columnType(mapping.cs, null, new Set());
  return candidate === trimmed || trimmed === '' ? mapping : { ...mapping, typeName: trimmed };
}
