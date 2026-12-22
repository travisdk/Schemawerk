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
  // Testene her handler om domænemodellen, medmindre de siger andet; standarden testes for sig.
  filter: { focus: 'domain' as const, ...filter },
});

async function chosen(files: readonly SourceFile[], filter?: CodeFilter) {
  const outline = await service.outline(files, options(filter));
  return outline.types
    .filter((t) => t.selected)
    .map((t) => t.name)
    .sort();
}

const DOMAIN = ['Customer', 'CustomerId', 'Entity', 'Money', 'Order', 'OrderLine', 'OrderStatus'];

describe('fokus', () => {
  it('domænemodellen: entiteter, værdiobjekter, enums og baseklasser', async () => {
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
  infrastructure: ['OrderConfiguration', 'SystemClock'],
  repository: ['IOrderRepository', 'OrderStore'],
  'domain-service': ['PriceCalculator'],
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
    expect(without).toEqual(['CustomerId', 'Entity', 'Money']);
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

describe('Clean Architecture', () => {
  const club = fixtureFiles('focus-clean');
  const MODEL = [
    'Address',
    'Booking',
    'BookingId',
    'CleaningService',
    'ConcertEvent',
    'Entity',
    'IAuditable',
    'Member',
    'MemberId',
    'MemberState',
    'SuspensionReason',
    'TournamentEvent',
  ];
  const REPOSITORIES = [
    'IBookings',
    'IMemberRepository',
    'IReadRepository',
    'IRepository',
    'IUnitOfWork',
    'MemberStore',
    'UnitOfWork',
  ];
  const SERVICES = ['BookingService', 'IBookingService'];
  const EVENTS = [
    'BookingPlacedEvent',
    'DomainEvent',
    'IDomainEvent',
    'MemberSuspended',
    'WelcomeSent',
  ];
  /** Uden Infrastructure er der ingen DbContext. */
  const domainOnly = club.filter((f) => !f.path.includes('Club.Infrastructure'));

  it('domænemodellen har kun entiteter, værdiobjekter, deres enums og baseklasser', async () => {
    // IAuditable implementeres af Member; SuspensionReason bruges kun som parameter; en entitet må
    // hedde …Service; ExportFormat, Result, Error og IOutcome hører ikke til modellen.
    expect(await chosen(club)).toEqual(MODEL);
  });

  it('repositories og unit of work er en gruppe, der kan tilvælges', async () => {
    expect(await chosen(club, { roles: ['repository'] })).toEqual(
      [...MODEL, ...REPOSITORIES].sort(),
    );
  });

  it('domænetjenester er en gruppe, der kan tilvælges', async () => {
    expect(await chosen(club, { roles: ['domain-service'] })).toEqual(
      [...MODEL, ...SERVICES].sort(),
    );
  });

  it('domænehændelser er en gruppe, der kan tilvælges, med de enums de bruger', async () => {
    expect(await chosen(club, { roles: ['domain-event'] })).toEqual(
      [...MODEL, ...EVENTS, 'SuspensionKind'].sort(),
    );
    const outline = await service.outline(club, options());
    const found = outline.types.filter((t) => t.role === 'domain-event').map((t) => t.name);
    expect(found.sort()).toEqual(EVENTS);
  });

  it('en entitet i EF Core-modellen er aldrig en hændelse, heller ikke uden entitetsbase', async () => {
    const outline = await service.outline(club, options());
    for (const name of ['ConcertEvent', 'TournamentEvent'])
      expect(outline.types.find((t) => t.name === name)).toMatchObject({
        role: null,
        selected: true,
      });
  });

  it('uden DbContext udelades hændelserne også, og en klasse med entitetsbase bliver', async () => {
    const names = await chosen(domainOnly);
    for (const name of EVENTS) expect(names).not.toContain(name);
    expect(names).toContain('TournamentEvent');
    // Uden DbContext og entitetsbase afgør navnet det: ConcertEvent regnes som hændelse.
    expect(names).not.toContain('ConcertEvent');
    expect(await chosen(domainOnly, { roles: ['domain-event'] })).toEqual(
      expect.arrayContaining(EVENTS),
    );
  });

  it('en hændelse, EF Core udelader med [NotMapped] eller Ignore, hører til gruppen', async () => {
    const text = `namespace App.Domain;
public class Order { public int Id {get;set;} public List<PaidEvent> Paid {get;set;} public List<SentEvent> Sent {get;set;} }
public class PaidEvent { public int Id {get;set;} }
[NotMapped] public class SentEvent { public int Id {get;set;} }
public class Db : DbContext { public DbSet<Order> Orders {get;set;}
  protected override void OnModelCreating(ModelBuilder b) { b.Entity<Order>().Ignore(o => o.Paid); } }`;
    expect(await chosen([{ path: 'App/M.cs', text }])).toEqual(['Order']);
  });

  it('tilvalgte hændelser vises som klasser med relationen fra entiteten', async () => {
    const { document } = await service.import(club, options({ roles: ['domain-event'] }));
    const id = (name: string) => document.nodes.find((n) => n.text === name)?.id;
    for (const name of EVENTS) expect(id(name), name).toBeDefined();
    expect(
      document.edges.some((e) => e.source === id('Member') && e.target === id('IDomainEvent')),
    ).toBe(true);
  });

  it('også ved projektfokus udelades repositories, tjenester og hændelser', async () => {
    const domain = await chosen(club, { focus: 'projects', projects: ['Club.Domain'] });
    expect(domain).toContain('Member');
    expect(domain.filter((n) => [...REPOSITORIES, ...SERVICES, ...EVENTS].includes(n))).toEqual([]);
  });

  it('en DbContext med IUnitOfWork er stadig en DbContext', async () => {
    const outline = await service.outline(club, options());
    expect(outline.types.find((t) => t.name === 'ClubContext')?.role).toBe('dbcontext');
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

describe('uden et angivet fokus', () => {
  const unset = { languages: ['csharp'] as const, includePrivate: false, target: 'class' as const };
  const club = fixtureFiles('focus-clean');
  const picked = async (files: readonly SourceFile[], filter?: CodeFilter) => {
    const outline = await service.outline(files, { ...unset, ...(filter ? { filter } : {}) });
    const names = outline.types.filter((t) => t.selected).map((t) => t.name);
    return { focus: outline.focus, hasEfModel: outline.hasEfModel, names: names.sort() };
  };

  it('med en DbContext er det datamodellen', async () => {
    const found = await picked(cqrs);
    expect(found).toMatchObject({ focus: 'ef', hasEfModel: true });
    expect(found.names).toEqual((await picked(cqrs, { focus: 'ef' })).names);
    expect(found.names).not.toContain('CustomerId');
  });

  it('uden en DbContext, eller uden en model i den, er det domænemodellen', async () => {
    expect(await picked(plain)).toMatchObject({ focus: 'domain', hasEfModel: false });
    const empty = [
      { path: 'App/Db.cs', text: 'public class Db : DbContext {}' },
      { path: 'App/Book.cs', text: 'namespace App.Domain; public class Book { }' },
    ];
    expect(await picked(empty)).toMatchObject({
      focus: 'domain',
      hasEfModel: false,
      names: ['Book'],
    });
  });

  it('grupper kan lægges oven på datamodellen, med de enums de bruger', async () => {
    const base = await picked(club);
    const events = await picked(club, { roles: ['domain-event'] });
    expect(events.focus).toBe('ef');
    expect(events.names.filter((n) => !base.names.includes(n))).toEqual([
      'BookingPlacedEvent',
      'DomainEvent',
      'IDomainEvent',
      'MemberSuspended',
      'SuspensionKind',
      'WelcomeSent',
    ]);
  });

  it('diagrammet husker det brugte fokus', async () => {
    for (const [files, focus] of [
      [cqrs, 'ef'],
      [plain, 'domain'],
    ] as const) {
      const { document } = await service.import(files, unset);
      expect(service.classChoicesOf(document)?.current.filter.focus).toBe(focus);
    }
  });
});
