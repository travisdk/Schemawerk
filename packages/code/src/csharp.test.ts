// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { csharpTypes } from './test-helpers';
import { fixture } from './test-utils';

const domain = async () =>
  csharpTypes(fixture('csharp').find((f) => f.path === 'Domain.cs')?.text ?? '', 'Domain.cs');
const get = async (name: string) => {
  const type = (await domain()).find((t) => t.name === name);
  if (!type) throw new Error(`missing ${name}`);
  return type;
};
const member = async (type: string, name: string) => {
  const m = (await get(type)).members.find((x) => x.name === name);
  if (!m) throw new Error(`missing ${type}.${name}`);
  return m;
};

describe('C#: typer', () => {
  it('genkender klasser, abstrakte klasser, interfaces, records, structs og enums', async () => {
    const kinds = Object.fromEntries((await domain()).map((t) => [t.name, t.kind]));
    expect(kinds).toMatchObject({
      IBorrowable: 'interface',
      Genre: 'enum',
      Item: 'class',
      Address: 'record',
      Point: 'struct',
    });
    expect((await get('Item')).isAbstract).toBe(true);
    expect((await get('Book')).isAbstract).toBe(false);
  });

  it('gemmer filbaseret navnerum, og blok-navnerum', async () => {
    expect((await get('Item')).namespace).toBe('Library.Domain');
    const [a] = await csharpTypes(
      'namespace A.B { public class X {} }\nnamespace C { class Y {} }',
    );
    expect(a?.namespace).toBe('A.B');
    const types = await csharpTypes(
      'namespace A.B { public class X {} }\nnamespace C { class Y {} }',
    );
    expect(types.find((t) => t.name === 'Y')?.namespace).toBe('C');
  });

  it('læser arv og implementering, generics og enumværdier', async () => {
    expect((await get('Item')).bases).toEqual(['IBorrowable']);
    expect((await get('Book')).bases).toEqual(['Item']);
    expect((await get('Repository')).typeParams).toEqual(['T']);
    expect((await get('Genre')).enumValues).toEqual([
      { name: 'Fiction', value: null },
      { name: 'Science', value: '10' },
      { name: 'History', value: null },
    ]);
  });

  it('indlejrede typer får det omsluttende navn som navnerum', async () => {
    const types = await csharpTypes('class Outer { public class Inner { public int A; } }');
    expect(types.find((t) => t.name === 'Inner')?.namespace).toBe('Outer');
  });
});

describe('C#: medlemmer', () => {
  it('felter og properties med type, synlighed og statisk', async () => {
    expect(await member('Item', 'Count')).toMatchObject({
      kind: 'field',
      isStatic: true,
      type: 'int',
      visibility: 'public',
    });
    expect(await member('Item', '_loans')).toMatchObject({
      kind: 'field',
      visibility: 'private',
      isReadonly: true,
    });
    expect(await member('Item', 'Subtitle')).toMatchObject({ kind: 'property', type: 'string?' });
    expect(await member('Item', 'ReplacementCost')).toMatchObject({
      visibility: 'protected',
      type: 'decimal',
    });
    expect(await member('Item', 'Loans')).toMatchObject({ type: 'IReadOnlyList<Loan>' });
  });

  it('metoder med parametre, standardværdier, returtype og abstrakt', async () => {
    const parse = await member('Item', 'Parse');
    expect(parse).toMatchObject({ kind: 'method', isStatic: true, type: 'Item' });
    expect(parse.params).toEqual([
      { name: 'text', type: 'string', optional: false, defaultValue: null },
      { name: 'strict', type: 'bool', optional: true, defaultValue: 'false' },
    ]);
    expect(await member('Item', 'LoanDays')).toMatchObject({ isAbstract: true, type: 'int' });
    expect(await member('IBorrowable', 'Return')).toMatchObject({ type: 'Loan?' });
  });

  it('generiske metoder og konstruktører', async () => {
    const [type] = await csharpTypes(
      'class A { public T Get<T>(int a) where T : class { return null; } public A(string s) {} }',
    );
    expect(type?.members.map((m) => `${m.kind}:${m.name}`)).toEqual([
      'method:Get<T>',
      'constructor:A',
    ]);
  });

  it('en records positionelle parametre bliver til properties', async () => {
    expect((await get('Address')).members.map((m) => `${m.name}:${m.type}`)).toEqual([
      'Street:string',
      'City:string',
    ]);
  });

  it('attributter med argumenter og kommentarmærker', async () => {
    const [type] = await csharpTypes(
      'class A {\n  [MaxLength(10)] [Column("n", TypeName = "text")] public string S { get; set; }\n  // @uml composition\n  public B Part { get; set; }\n}',
    );
    const s = type?.members[0];
    expect(s?.attributes).toEqual([
      { name: 'MaxLength', args: ['10'] },
      { name: 'Column', args: ['n', 'TypeName=text'] },
    ]);
    expect(type?.members[1]?.tags).toEqual(['composition']);
  });
});

describe('C#: robusthed', () => {
  it('kode der ikke kan oversættes giver stadig de typer der kan læses', async () => {
    const types = await csharpTypes(
      fixture('csharp').find((f) => f.path === 'Broken.cs')?.text ?? '',
      'Broken.cs',
    );
    const names = types.map((t) => t.name);
    expect(names).toContain('Good');
    expect(types.find((t) => t.name === 'Good')?.members.map((m) => m.name)).toEqual([
      'Id',
      'Name',
    ]);
  });

  it('tom fil og ren tekst giver ingen typer', async () => {
    expect(await csharpTypes('')).toEqual([]);
    expect(await csharpTypes('this is not code at all')).toEqual([]);
  });
});
