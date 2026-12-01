// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { tsTypes } from './test-helpers';
import { fixture } from './test-utils';

const library = async () => tsTypes(fixture('typescript')[0]?.text ?? '', 'library.ts');
const get = async (name: string) => {
  const type = (await library()).find((t) => t.name === name);
  if (!type) throw new Error(`missing ${name}`);
  return type;
};
const member = async (type: string, name: string) => {
  const m = (await get(type)).members.find((x) => x.name === name);
  if (!m) throw new Error(`missing ${type}.${name}`);
  return m;
};

describe('TypeScript: typer', () => {
  it('genkender klasser, abstrakte klasser, interfaces og enums', async () => {
    const kinds = Object.fromEntries((await library()).map((t) => [t.name, t.kind]));
    expect(kinds).toMatchObject({
      Identified: 'interface',
      Genre: 'enum',
      Item: 'class',
      Book: 'class',
    });
    expect((await get('Item')).isAbstract).toBe(true);
  });

  it('skiller extends og implements, og generics', async () => {
    expect((await get('Book')).bases).toEqual(['Item']);
    expect((await get('Item')).implemented).toEqual(['Borrowable']);
    expect((await get('Borrowable')).bases).toEqual(['Identified']);
    expect((await get('Repository')).typeParams).toEqual(['T']);
  });

  it('enum med tal og tekst, modul og navnerum', async () => {
    expect((await get('Genre')).enumValues).toEqual([
      { name: 'Fiction', value: null },
      { name: 'Science', value: '10' },
      { name: 'Label', value: "'label'" },
    ]);
    expect((await get('Item')).module).toBe('library');
    expect((await get('Point')).namespace).toBe('Geometry');
  });

  it('typealiasser for objekter bliver til interfaces; unioner springes over', async () => {
    const types = await tsTypes(
      'export type P = { x: number };\nexport type Id = string | number;',
    );
    expect(types.map((t) => `${t.kind}:${t.name}`)).toEqual(['interface:P']);
  });
});

describe('TypeScript: medlemmer', () => {
  it('felter med synlighed, statisk, readonly, valgfri og afledt type', async () => {
    expect(await member('Item', 'count')).toMatchObject({ isStatic: true, type: 'number' });
    expect(await member('Item', 'id')).toMatchObject({ isReadonly: true, type: 'number' });
    expect(await member('Item', 'subtitle')).toMatchObject({ type: 'string?' });
    expect(await member('Item', 'cost')).toMatchObject({ visibility: 'protected', type: 'number' });
    expect(await member('Item', 'secret')).toMatchObject({ visibility: 'private' });
    expect(await member('Item', 'tags')).toMatchObject({ type: 'Set<string>' });
    expect(await member('Item', 'author')).toMatchObject({ type: 'Author?' });
    expect(await member('Borrowable', 'note')).toMatchObject({ type: 'string?' });
  });

  it('metoder, konstruktør med parameter-properties og accessors', async () => {
    const parse = await member('Item', 'parse');
    expect(parse.params).toEqual([
      { name: 'text', type: 'string', optional: false, defaultValue: null },
      { name: 'strict', type: 'boolean', optional: true, defaultValue: null },
    ]);
    expect(await member('Item', 'loanDays')).toMatchObject({ isAbstract: true, type: 'number' });
    expect(await member('Item', 'return')).toMatchObject({ type: 'Loan?' });
    expect(await member('Item', 'Item')).toMatchObject({ kind: 'constructor' });
    expect(await member('Item', 'kind')).toMatchObject({
      kind: 'property',
      isReadonly: true,
      type: 'string',
    });
    expect(await member('Item', 'label')).toMatchObject({ kind: 'property', type: 'string' });
  });

  it('rest-parametre og generiske metoder', async () => {
    const [type] = await tsTypes('class A { run<U>(a: number, ...rest: U[]): Promise<void> {} }');
    const run = type?.members[0];
    expect(run?.name).toBe('run<U>');
    expect(run?.params.map((p) => p.name)).toEqual(['a', '...rest']);
  });
});

describe('TypeScript: robusthed', () => {
  it('ufuldstændig kode giver de typer der kan læses', async () => {
    const types = await tsTypes(
      'export class Ok { a: number = 1; }\nexport class Broken { b: ; run( { }',
    );
    expect(types.map((t) => t.name)).toContain('Ok');
  });

  it('tom fil giver ingen typer', async () => {
    expect(await tsTypes('')).toEqual([]);
  });
});
