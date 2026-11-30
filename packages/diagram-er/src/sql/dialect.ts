// Copyright (c) 2026 Henrik Juhl. All rights reserved.

export type SqlDialect = 'sqlserver' | 'postgresql' | 'sqlite';

export const SQL_DIALECTS: readonly SqlDialect[] = ['sqlserver', 'postgresql', 'sqlite'];

export const DIALECT_NAMES: Record<SqlDialect, string> = {
  sqlserver: 'SQL Server',
  postgresql: 'PostgreSQL',
  sqlite: 'SQLite',
};

/** Kendetegn for hver dialekt; den med flest træf vinder. */
const SIGNS: Record<SqlDialect, readonly RegExp[]> = {
  sqlserver: [
    /\[[^\]\n]+\]/,
    /^\s*GO\s*$/im,
    /\bIDENTITY\s*\(/i,
    /\bN?VARCHAR\s*\(\s*MAX\s*\)/i,
    /\bNVARCHAR\b/i,
    /\bDATETIME2\b/i,
    /\bUNIQUEIDENTIFIER\b/i,
    /\bdbo\./i,
    /\bBIT\b/i,
  ],
  postgresql: [
    /\b(BIG|SMALL)?SERIAL\b/i,
    /::\s*\w+/,
    /\bTIMESTAMPTZ\b/i,
    /\bJSONB\b/i,
    /\bGENERATED\s+(ALWAYS|BY\s+DEFAULT)\s+AS\s+IDENTITY\b/i,
    /\bUUID\b/i,
    /\bBOOLEAN\b/i,
    /\bDOUBLE\s+PRECISION\b/i,
  ],
  sqlite: [/\bAUTOINCREMENT\b/i, /\bWITHOUT\s+ROWID\b/i, /\bPRAGMA\b/i, /\bSTRICT\s*;/i],
};

/** Gætter dialekten ud fra kendetegn i teksten; null hvis intet tyder på en bestemt. */
export function detectDialect(source: string): SqlDialect | null {
  let best: SqlDialect | null = null;
  let bestScore = 0;
  for (const dialect of SQL_DIALECTS) {
    const score = SIGNS[dialect].filter((sign) => sign.test(source)).length;
    if (score > bestScore) {
      best = dialect;
      bestScore = score;
    }
  }
  return best;
}

/** Ord der skal citeres som navne i alle tre dialekter. */
const RESERVED = new Set(
  'add all alter and as asc by check column constraint create default delete desc distinct drop exists foreign from grant group having in index insert into is join key left like limit not null on or order primary references right select set table to union unique update user values view where with'.split(
    ' ',
  ),
);

/** Citerer et navn, når det er nødvendigt: [navn] i SQL Server, "navn" ellers. */
export function quoteName(name: string, dialect: SqlDialect): string {
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !RESERVED.has(name.toLowerCase())) return name;
  return dialect === 'sqlserver'
    ? `[${name.replace(/]/g, ']]')}]`
    : `"${name.replace(/"/g, '""')}"`;
}

/**
 * Generiske typenavne der ikke findes i dialekten, oversættes; alt andet
 * skrives som det står (så en dialekts egne typer bevares).
 */
const TYPE_MAP: Record<SqlDialect, Record<string, string>> = {
  sqlserver: {
    boolean: 'BIT',
    bool: 'BIT',
    string: 'NVARCHAR(255)',
    uuid: 'UNIQUEIDENTIFIER',
    timestamp: 'DATETIME2',
    timestamptz: 'DATETIMEOFFSET',
    json: 'NVARCHAR(MAX)',
    jsonb: 'NVARCHAR(MAX)',
    serial: 'INT IDENTITY(1,1)',
    bigserial: 'BIGINT IDENTITY(1,1)',
    double: 'FLOAT',
  },
  postgresql: {
    datetime: 'TIMESTAMP',
    datetime2: 'TIMESTAMP',
    string: 'VARCHAR(255)',
    bit: 'BOOLEAN',
    uniqueidentifier: 'UUID',
    double: 'DOUBLE PRECISION',
    tinyint: 'SMALLINT',
  },
  sqlite: {
    string: 'TEXT',
    uuid: 'TEXT',
    json: 'TEXT',
    jsonb: 'TEXT',
    serial: 'INTEGER',
    bigserial: 'INTEGER',
    boolean: 'INTEGER',
    bool: 'INTEGER',
  },
};

export function sqlType(type: string, dialect: SqlDialect): string {
  const trimmed = type.trim();
  if (!trimmed) return dialect === 'sqlite' ? 'TEXT' : 'VARCHAR(255)';
  return TYPE_MAP[dialect][trimmed.toLowerCase()] ?? trimmed;
}
