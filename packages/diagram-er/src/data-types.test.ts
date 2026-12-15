// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { DATA_TYPES, lookupDataType, unknownTypes } from './data-types';
import { parseAttribute } from './entity';
import { SQL_DIALECTS, sqlType } from './sql/dialect';

describe('datatyper: én kilde for SQL- og EF Core-eksporten', () => {
  it('SQL-eksporten skriver de typer, som kun den ene af dem kendte', () => {
    expect(sqlType('money', 'sqlite')).toBe('NUMERIC');
    expect(sqlType('smallmoney', 'postgresql')).toBe('MONEY');
    expect(sqlType('datetimeoffset', 'postgresql')).toBe('TIMESTAMPTZ');
    expect(sqlType('guid', 'sqlserver')).toBe('UNIQUEIDENTIFIER');
    expect(sqlType('blob', 'postgresql')).toBe('BYTEA');
    expect(sqlType('bit', 'postgresql')).toBe('BOOLEAN');
  });

  it('en type uden særskrivning passerer uændret', () => {
    expect(sqlType('int', 'sqlserver')).toBe('int');
    expect(sqlType('decimal(10,2)', 'postgresql')).toBe('decimal(10,2)');
    expect(sqlType('', 'sqlite')).toBe('TEXT');
  });

  it('en type kan slås op uanset store og små bogstaver og aliasser', () => {
    expect(lookupDataType('Money')?.names).toContain('money');
    expect(lookupDataType('DOUBLE PRECISION')?.cs).toBe('double');
    expect(lookupDataType('decimal(10,2)')?.cs).toBe('decimal');
    expect(lookupDataType('ukendt')).toBeNull();
  });

  it('hvert navn hører til højst én type', () => {
    const seen = new Map<string, string>();
    for (const type of DATA_TYPES) {
      for (const name of type.names) {
        expect(seen.get(name), `${name} er med to gange`).toBeUndefined();
        seen.set(name, type.names[0] ?? name);
      }
    }
  });

  it('SQL-eksporten bruger de skrivemåder, der står i kilden, for hver dialekt', () => {
    for (const type of DATA_TYPES) {
      for (const dialect of SQL_DIALECTS) {
        const written = type.sql?.[dialect];
        if (written !== undefined) expect(sqlType(type.names[0] ?? '', dialect)).toBe(written);
      }
    }
  });
});

describe('ukendte typer i formularen', () => {
  it('nævner kun typer der ikke findes, og en tom type er ikke en fejl', () => {
    expect(
      unknownTypes(['id: int PK', 'navn: strng', 'pris: money', 'note', 'x: Varchar(20)']),
    ).toEqual(['strng']);
  });

  it('samme type flere gange nævnes én gang', () => {
    expect(unknownTypes(['a: foo', 'b: foo NN'])).toEqual(['foo']);
  });
});

describe('kolon til sidst i typen', () => {
  it('fjernes, så advarslen og den gemte type stemmer overens', () => {
    expect(parseAttribute('name: string:')?.type).toBe('string');
    expect(unknownTypes(['name: string:'])).toEqual([]);
    expect(unknownTypes(['name: strin:'])).toEqual(['strin']);
  });
});
