// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { DATA_TYPES } from '@schemawerk/diagram-er';
import { describe, expect, it } from 'vitest';
import { columnMapping } from './gen-efcore-columns';

describe('ER-datatyper → C#-typer (EF Core)', () => {
  it('de typer der før blev til string får den rigtige C#-type', () => {
    expect(columnMapping('bit').cs).toBe('bool');
    expect(columnMapping('money').cs).toBe('decimal');
    expect(columnMapping('smallmoney').cs).toBe('decimal');
    expect(columnMapping('datetimeoffset').cs).toBe('DateTimeOffset');
    expect(columnMapping('timestamptz').cs).toBe('DateTimeOffset');
    expect(columnMapping('double precision').cs).toBe('double');
    expect(columnMapping('bytea').cs).toBe('byte[]');
  });

  it('en datatype der ikke er standard, gemmes som TypeName så den kan læses tilbage', () => {
    expect(columnMapping('money').typeName).toBe('money');
    expect(columnMapping('datetimeoffset').typeName).toBe('datetimeoffset');
    expect(columnMapping('bit').typeName).toBe('bit');
    expect(columnMapping('int').typeName).toBeNull();
  });

  it('generelle typer får ingen TypeName; string får MaxLength(255) som SQL-eksporten', () => {
    for (const type of ['int', 'boolean', 'date', 'uuid', 'decimal']) {
      expect(columnMapping(type).typeName, type).toBeNull();
    }
    expect(columnMapping('string')).toEqual({ cs: 'string', maxLength: 255, typeName: null });
  });

  it('varchar(100) beholder TypeName sammen med MaxLength(100)', () => {
    expect(columnMapping('varchar(100)')).toEqual({
      cs: 'string',
      maxLength: 100,
      typeName: 'varchar(100)',
    });
  });

  it('kendte typer uden for listen bliver stadig til string', () => {
    expect(columnMapping('xml').cs).toBe('string');
    expect(columnMapping('ukendttype').cs).toBe('string');
  });

  it('alle typer i kilden får den C#-type, kilden angiver', () => {
    for (const type of DATA_TYPES) {
      if (type.cs === undefined) continue;
      for (const name of type.names) expect(columnMapping(name).cs, name).toBe(type.cs);
    }
  });
});
