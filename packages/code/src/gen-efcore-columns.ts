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
  const sized = /^(n?varchar|n?char)\((\d+)\)$/.exec(lower);
  let mapping: ColumnMapping;
  if (sized) {
    mapping = { cs: 'string', maxLength: Number(sized[2]), typeName: null };
  } else {
    // Datatyper med parametre (decimal(10,2)) får C#-typen for grundtypen og gemmes som TypeName.
    mapping = { cs: lookupDataType(trimmed)?.cs ?? 'string', maxLength: null, typeName: null };
  }
  const candidate = columnType(mapping.cs, mapping.maxLength, new Set());
  return candidate === trimmed || trimmed === '' ? mapping : { ...mapping, typeName: trimmed };
}
