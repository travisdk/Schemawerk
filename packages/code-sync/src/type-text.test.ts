// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { formatMember, parseMember } from './member-lines';
import { emptyMember } from './model';
import { elementOf, normalizeNullable, parseTypeExpr, unwrapNullable } from './type-text';

describe('typeudtryk', () => {
  it('deler navn, generics, nullable og arrays', () => {
    expect(parseTypeExpr('List<Item>?')).toMatchObject({
      name: 'List',
      nullable: true,
      text: 'List<Item>?',
    });
    expect(parseTypeExpr('Dictionary<string, List<int>>').args.map((a) => a.text)).toEqual([
      'string',
      'List<int>',
    ]);
    expect(parseTypeExpr('Item[]')).toMatchObject({ name: 'Item', arrays: 1 });
    expect(parseTypeExpr('System.Guid').name).toBe('Guid');
    expect(parseTypeExpr('string | null')).toMatchObject({ name: 'string', nullable: true });
  });

  it('samlinger giver elementtypen; andre ikke', () => {
    expect(elementOf(parseTypeExpr('ICollection<Order>'))?.name).toBe('Order');
    expect(elementOf(parseTypeExpr('Order[]'))?.name).toBe('Order');
    expect(elementOf(parseTypeExpr('Array<Order>'))?.name).toBe('Order');
    expect(elementOf(parseTypeExpr('Order'))).toBeNull();
    expect(unwrapNullable(parseTypeExpr('Order?')).nullable).toBe(false);
  });

  it('nullable normaliseres kun for simple unioner', () => {
    expect(normalizeNullable('Loan | null')).toBe('Loan?');
    expect(normalizeNullable('T | undefined')).toBe('T?');
    expect(normalizeNullable('string | number')).toBe('string | number');
  });
});

describe('medlemslinjer', () => {
  it('skriver og læser attributter og operationer tilbage', () => {
    const attribute = {
      ...emptyMember('property', 'Total'),
      type: 'decimal',
      isStatic: true,
      visibility: 'protected' as const,
    };
    expect(formatMember(attribute)).toBe('{static} # Total: decimal');
    expect(parseMember('{static} # Total: decimal')).toMatchObject({
      isOperation: false,
      name: 'Total',
      type: 'decimal',
      isStatic: true,
      visibility: 'protected',
    });
    const op = parseMember(
      '{abstract} + Run(a: int, b: Dictionary<string, int> = null): Task<bool>',
    );
    expect(op).toMatchObject({
      isOperation: true,
      name: 'Run',
      type: 'Task<bool>',
      isAbstract: true,
    });
    expect(op?.params).toEqual([
      { name: 'a', type: 'int', optional: false, defaultValue: null },
      { name: 'b', type: 'Dictionary<string, int>', optional: true, defaultValue: 'null' },
    ]);
  });

  it('uden synlighed er medlemmet offentligt; tom linje giver intet', () => {
    expect(parseMember('name: string')?.visibility).toBe('public');
    expect(parseMember('name?: string')).toMatchObject({ name: 'name', type: 'string?' });
    expect(parseMember('  ')).toBeNull();
  });
});
