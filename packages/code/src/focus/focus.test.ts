// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { beforeAll, describe, expect, it } from 'vitest';
import type { CodeFilter, CodeImportService, CodeRole, SourceFile } from '@schemawerk/core';
import { createCodeImportService } from '../service';
import { nodeWasm } from '../test-utils';
import { fixtureFiles } from './fixtures';

let service: CodeImportService;
const cqrs = fixtureFiles('focus-cqrs');
const plain = fixtureFiles('focus-plain');
const ts = fixtureFiles('focus-ts');

beforeAll(() => {
  service = createCodeImportService(nodeWasm);
});

const options = (filter?: CodeFilter) => ({
  languages: ['csharp', 'typescript'] as const,
  includePrivate: false,
  target: 'class' as const,
  ...(filter ? { filter } : {}),
});

async function chosen(files: readonly SourceFile[], filter?: CodeFilter) {
  const outline = await service.outline(files, options(filter));
  return outline.types
    .filter((t) => t.selected)
    .map((t) => t.name)
    .sort();
}

const DOMAIN = [
  'Customer',
  'CustomerId',
  'Entity',
  'IOrderRepository',
  'Money',
  'Order',
  'OrderLine',
  'OrderStatus',
  'PriceCalculator',
];

describe('fokus', () => {
  it('domænemodellen er standard: entiteter, værdiobjekter, enums og domæne-interfaces', async () => {
    expect(await chosen(cqrs)).toEqual(DOMAIN);
    expect(await chosen(cqrs, { focus: 'domain' })).toEqual(DOMAIN);
  });

  it('kun EF Core giver typerne i modellen', async () => {
    expect(await chosen(cqrs, { focus: 'ef' })).toEqual([
      'Customer',
      'Entity',
      'Money',
      'Order',
      'OrderLine',
      'OrderStatus',
    ]);
  });

  it('kun EF Core kræver en DbContext', async () => {
    await expect(service.outline(plain, options({ focus: 'ef' }))).rejects.toThrow('DbContext');
  });

  it('projekter: de valgte, stadig uden infrastruktur og applikationslogik', async () => {
    expect(await chosen(cqrs, { focus: 'projects', projects: ['Shop.Domain'] })).toEqual(DOMAIN);
    expect(await chosen(cqrs, { focus: 'projects', projects: ['Shop.Application'] })).toEqual([
      'IClock',
    ]);
  });

  it('alt tager alle typer med', async () => {
    const outline = await service.outline(cqrs, options({ focus: 'all' }));
    expect(outline.types.every((t) => t.selected)).toBe(true);
    expect(outline.solution).toBe('Shop');
    expect(outline.projects).toEqual([
      'Shop.Api',
      'Shop.Application',
      'Shop.Checks',
      'Shop.Domain',
      'Shop.Infrastructure',
    ]);
  });

  it('uden DbContext udledes domænet af mappen, også navne der ligner en forespørgsel', async () => {
    expect(await chosen(plain)).toEqual(['Author', 'Book', 'Genre', 'LoanRequest']);
  });
});

const EXPECTED: Partial<Record<CodeRole, readonly string[]>> = {
  test: ['OrderTests'],
  migration: ['Initial'],
  dbcontext: ['ShopContext'],
  entry: ['DependencyInjection', 'Program'],
  extension: ['Text'],
  controller: ['OrderEndpoints', 'Orders'],
  handler: ['Announcer', 'Courier', 'PlaceOrderHandler', 'Timing'],
  message: ['FindOrderQuery', 'ICommand', 'PlaceOrderCommand', 'ShipIt'],
  validator: ['OrderRules', 'PlaceOrderValidator'],
  dto: ['OrderDto', 'PlaceOrderRequest'],
  mapping: ['OrderMaps'],
  infrastructure: ['OrderConfiguration', 'OrderStore', 'SystemClock'],
  other: ['IClock'],
};

describe('genkendelse og udeladte grupper', () => {
  it.each(Object.entries(EXPECTED))('gruppen %s', async (role, names) => {
    const outline = await service.outline(cqrs, options());
    const found = outline.types
      .filter((t) => (t.role ?? (t.selected ? null : 'other')) === role)
      .map((t) => t.name)
      .sort();
    expect(found).toEqual(names);
    const added = await chosen(cqrs, { roles: [role as CodeRole] });
    expect(added).toEqual([...DOMAIN, ...(names ?? [])].sort());
  });
});

describe('træ og relationsled', () => {
  it('fravalg af en gren, med et tilvalg længere nede', async () => {
    const without = await chosen(cqrs, { exclude: ['Shop.Domain/Entities'] });
    expect(without).toEqual([
      'CustomerId',
      'Entity',
      'IOrderRepository',
      'Money',
      'PriceCalculator',
    ]);
    const back = await chosen(cqrs, {
      exclude: ['Shop.Domain'],
      include: ['Shop.Domain/ValueObjects'],
    });
    expect(back).toEqual(['CustomerId', 'Money']);
  });

  it('kun naboerne inden for det valgte antal led', async () => {
    const near = (depth: number) => chosen(cqrs, { around: { types: ['OrderLine'], depth } });
    expect(await near(0)).toEqual(['OrderLine']);
    expect(await near(1)).toEqual(['Entity', 'Order', 'OrderLine']);
    expect(await near(2)).toContain('Money');
  });

  it('importen bygger diagrammet af de valgte typer', async () => {
    const { document } = await service.import(
      cqrs,
      options({ exclude: ['Shop.Domain/Primitives'] }),
    );
    expect(document.nodes.map((n) => n.text)).not.toContain('Entity<TId>');
    // Uden Entity, og CustomerId vises som Customers id-type frem for som en klasse.
    expect(document.nodes).toHaveLength(DOMAIN.length - 2);
  });
});

describe('navnesammenfald', () => {
  it('en klasse med samme navn i en klientapp fortrænger ikke domænets', async () => {
    const client = {
      path: 'focus-cqrs/Shop.Api/Client/Money.cs',
      text: `namespace Shop.Api.Client;
public class Money { public int A {get;set;} public int B {get;set;} public int C {get;set;} }`,
    };
    const outline = await service.outline([...cqrs, client], options({ focus: 'ef' }));
    const money = outline.types.filter((t) => t.name === 'Money' && t.selected);
    expect(money.map((t) => t.path[0])).toEqual(['Shop.Domain']);
  });
});

describe('TypeScript', () => {
  it('tests, konfiguration og genererede filer udelades, og pakker kan vælges', async () => {
    expect(await chosen(ts)).toEqual(['AdminPanel', 'Cart', 'CartItem']);
    expect(await chosen(ts, { focus: 'projects', projects: ['@acme/shop'] })).toEqual([
      'Cart',
      'CartItem',
    ]);
    expect(await chosen(ts, { roles: ['generated'] })).toContain('ApiClient');
    expect(await chosen(ts, { exclude: ['@acme/shop/src/model'] })).toEqual(['AdminPanel']);
  });
});
