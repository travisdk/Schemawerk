// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { lookupDataType } from '../data-types';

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
 * Skrivemåden af en datatype i dialekten (fra den fælles liste i `data-types.ts`). En type der ikke
 * står der, skrives som den står, så en dialekts egne typer bevares.
 */
export function sqlType(type: string, dialect: SqlDialect): string {
  const trimmed = type.trim();
  if (!trimmed) return dialect === 'sqlite' ? 'TEXT' : 'VARCHAR(255)';
  return lookupDataType(trimmed)?.sql?.[dialect] ?? trimmed;
}
