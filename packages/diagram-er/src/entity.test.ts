// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { formatAttribute, parseAttribute } from './entity';
import { attr } from './test-utils';

describe('attributternes tekstform', () => {
  it('skriver og læser alle felter', () => {
    const a = attr('email', 'VARCHAR(255)', {
      unique: true,
      nullable: false,
      default: "'x'",
      comment: 'login',
    });
    const text = formatAttribute(a);
    expect(text).toBe("email: VARCHAR(255) UQ NN = 'x' -- login");
    expect(parseAttribute(text)).toEqual(a);
  });

  it('primærnøgler er altid påkrævede; FK og typer med mellemrum', () => {
    expect(parseAttribute('id: int PK')).toMatchObject({ pk: true, nullable: false });
    expect(parseAttribute('ts: timestamp with time zone FK')).toMatchObject({
      type: 'timestamp with time zone',
      fk: true,
      nullable: true,
    });
  });

  it('læser også SQL-ord og ? tolerant', () => {
    expect(parseAttribute('id INT primary key')).toMatchObject({ name: 'id INT', pk: true });
    expect(parseAttribute('id: INT PRIMARY KEY')).toMatchObject({
      name: 'id',
      type: 'INT',
      pk: true,
    });
    expect(parseAttribute('a: int not null unique')).toMatchObject({
      nullable: false,
      unique: true,
    });
    expect(parseAttribute('b: int ?')).toMatchObject({ nullable: true });
    expect(parseAttribute('   ')).toBeNull();
    expect(parseAttribute(': int')).toBeNull();
  });
});
