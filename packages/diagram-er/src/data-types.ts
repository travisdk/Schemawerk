// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { parseAttribute } from './entity';
import type { SqlDialect } from './sql/dialect';

/**
 * Den fælles liste over datatyper, som både SQL-eksporten (`sql/dialect.ts`) og EF Core-eksporten
 * (`code`) bruger. En type kan have flere navne (aliasser); det første er det navn, der skrives.
 */
export interface DataType {
  /** Navnene typen går under, med små bogstaver. */
  readonly names: readonly string[];
  /** C#-typen uden `?`. Mangler den, bliver typen til string i EF Core-eksporten. */
  readonly cs?: string;
  /** Skrivemåden i en dialekt. Mangler en dialekt, skrives typen som den står. */
  readonly sql?: Partial<Record<SqlDialect, string>>;
}

export const DATA_TYPES: readonly DataType[] = [
  { names: ['int', 'integer', 'int4'], cs: 'int' },
  { names: ['bigint', 'int8'], cs: 'long' },
  { names: ['smallint', 'int2'], cs: 'short' },
  { names: ['tinyint'], cs: 'byte', sql: { postgresql: 'SMALLINT' } },
  {
    names: ['serial', 'serial4'],
    cs: 'int',
    sql: { sqlserver: 'INT IDENTITY(1,1)', sqlite: 'INTEGER' },
  },
  {
    names: ['bigserial', 'serial8'],
    cs: 'long',
    sql: { sqlserver: 'BIGINT IDENTITY(1,1)', sqlite: 'INTEGER' },
  },
  { names: ['boolean', 'bool'], cs: 'bool', sql: { sqlserver: 'BIT', sqlite: 'INTEGER' } },
  { names: ['bit'], cs: 'bool', sql: { postgresql: 'BOOLEAN' } },
  { names: ['decimal', 'numeric'], cs: 'decimal' },
  { names: ['money'], cs: 'decimal', sql: { sqlite: 'NUMERIC' } },
  { names: ['smallmoney'], cs: 'decimal', sql: { postgresql: 'MONEY', sqlite: 'NUMERIC' } },
  {
    names: ['double', 'double precision', 'float8'],
    cs: 'double',
    sql: { sqlserver: 'FLOAT', postgresql: 'DOUBLE PRECISION' },
  },
  { names: ['float', 'real', 'float4'], cs: 'float' },
  { names: ['datetime'], cs: 'DateTime', sql: { postgresql: 'TIMESTAMP' } },
  { names: ['datetime2'], cs: 'DateTime', sql: { postgresql: 'TIMESTAMP' } },
  { names: ['smalldatetime'], cs: 'DateTime', sql: { postgresql: 'TIMESTAMP' } },
  { names: ['timestamp'], cs: 'DateTime', sql: { sqlserver: 'DATETIME2' } },
  { names: ['timestamptz'], cs: 'DateTimeOffset', sql: { sqlserver: 'DATETIMEOFFSET' } },
  { names: ['datetimeoffset'], cs: 'DateTimeOffset', sql: { postgresql: 'TIMESTAMPTZ' } },
  { names: ['date'], cs: 'DateOnly' },
  { names: ['time'], cs: 'TimeSpan' },
  { names: ['interval'], cs: 'TimeSpan' },
  {
    names: ['uuid', 'uniqueidentifier', 'guid'],
    cs: 'Guid',
    sql: { sqlserver: 'UNIQUEIDENTIFIER', postgresql: 'UUID', sqlite: 'TEXT' },
  },
  { names: ['char'], cs: 'char' },
  { names: ['varchar', 'nvarchar', 'varchar2', 'character varying'], cs: 'string' },
  {
    names: ['string'],
    cs: 'string',
    sql: { sqlserver: 'NVARCHAR(255)', postgresql: 'VARCHAR(255)', sqlite: 'TEXT' },
  },
  { names: ['text', 'clob', 'ntext'], cs: 'string' },
  { names: ['xml'], cs: 'string' },
  { names: ['json'], cs: 'string', sql: { sqlserver: 'NVARCHAR(MAX)', sqlite: 'TEXT' } },
  { names: ['jsonb'], cs: 'string', sql: { sqlserver: 'NVARCHAR(MAX)', sqlite: 'TEXT' } },
  {
    names: ['blob', 'bytea', 'varbinary', 'binary', 'image'],
    cs: 'byte[]',
    sql: { sqlserver: 'VARBINARY(MAX)', postgresql: 'BYTEA' },
  },
];

const BY_NAME = new Map<string, DataType>(
  DATA_TYPES.flatMap((type) => type.names.map((name) => [name, type] as const)),
);

/**
 * Slår en datatype op uden hensyn til store og små bogstaver. En parameter som `(10,2)` tages ikke
 * med, så `decimal(10,2)` finder `decimal`. Ukendte typer giver null.
 */
export function lookupDataType(type: string): DataType | null {
  const lower = type.trim().toLowerCase();
  return BY_NAME.get(lower) ?? BY_NAME.get(lower.replace(/\s*\(.*$/, '').trim()) ?? null;
}

/** De typer der vises som eksempler i formularen. */
export const TYPE_EXAMPLES = ['int', 'varchar(100)', 'text', 'date', 'boolean', 'uuid'] as const;

/** Typer i attributlinjerne (`navn: type …`) som ikke findes i listen; de gemmes uændret. */
export function unknownTypes(lines: readonly string[]): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    const type = parseAttribute(line)?.type ?? '';
    if (type && !lookupDataType(type)) found.add(type);
  }
  return [...found];
}
