// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { column, columns, context, ef, names, relation, table } from './efcore-test-helpers';

describe('EF Core: værdikonverteringer', () => {
  const ENUM = `#nullable enable
    public enum Status { Open, Closed }
    public enum Small : byte { A, B }
    public class Ticket { public int Id {get;set;} public Status Status {get;set;} public Small Size {get;set;} public Status? Previous {get;set;} }`;

  it('en enum uden konvertering gemmes som tal', async () => {
    const m = await ef(`${ENUM}${context({ Ticket: 'Tickets' })}`);
    expect(column(m, 'Tickets', 'Status')).toMatchObject({ type: 'int', nullable: false });
    expect(column(m, 'Tickets', 'Size').type).toBe('tinyint');
    expect(column(m, 'Tickets', 'Previous').nullable).toBe(true);
  });

  it('HasConversion<string>() gemmer en enum som tekst, med længde fra HasMaxLength', async () => {
    const m = await ef(
      `${ENUM}${context(
        { Ticket: 'Tickets' },
        `modelBuilder.Entity<Ticket>().Property(t => t.Status).HasConversion<string>().HasMaxLength(20);`,
      )}`,
    );
    expect(column(m, 'Tickets', 'Status').type).toBe('varchar(20)');
  });

  it('HasConversion<int>() og HasConversion<string>() uden længde', async () => {
    const m = await ef(
      `${ENUM}${context(
        { Ticket: 'Tickets' },
        `modelBuilder.Entity<Ticket>().Property(t => t.Size).HasConversion<int>();
       modelBuilder.Entity<Ticket>().Property(t => t.Previous).HasConversion<string>();`,
      )}`,
    );
    expect(column(m, 'Tickets', 'Size').type).toBe('int');
    expect(column(m, 'Tickets', 'Previous')).toMatchObject({ type: 'text', nullable: true });
  });

  it("HasConversion med lambdaer tager kolonnetypen fra værditypens medlem (stærkt typede id'er)", async () => {
    const m = await ef(`#nullable enable
      public readonly record struct OrderId(Guid Value);
      public readonly record struct Sku(string Value);
      public class Order { public OrderId Id {get;set;} public Sku Sku {get;set;} }
      ${context(
        { Order: 'Orders' },
        `modelBuilder.Entity<Order>().Property(o => o.Id).HasConversion(id => id.Value, v => new OrderId(v));
         modelBuilder.Entity<Order>().Property(o => o.Sku).HasConversion(s => s.Value, v => new Sku(v)).HasMaxLength(12);`,
      )}`);
    expect(column(m, 'Orders', 'Id')).toMatchObject({ type: 'uuid', pk: true, nullable: false });
    expect(column(m, 'Orders', 'Sku')).toMatchObject({ type: 'varchar(12)', nullable: false });
  });

  it('HasColumnType og HasPrecision vinder over typen fra C#', async () => {
    const m = await ef(`#nullable enable
      public class Item { public int Id {get;set;} public decimal Price {get;set;} public decimal Tax {get;set;} public string Note {get;set;} = ""; }
      ${context(
        { Item: 'Items' },
        `modelBuilder.Entity<Item>().Property(i => i.Price).HasPrecision(10, 2);
         modelBuilder.Entity<Item>().Property(i => i.Tax).HasColumnType("money");
         modelBuilder.Entity<Item>().Property(i => i.Note).HasMaxLength(40).HasDefaultValue("x");`,
      )}`);
    expect(column(m, 'Items', 'Price').type).toBe('decimal(10,2)');
    expect(column(m, 'Items', 'Tax').type).toBe('money');
    expect(column(m, 'Items', 'Note')).toMatchObject({ type: 'varchar(40)', default: 'x' });
  });
});

describe('EF Core: værdikonverteringer med konverterklasser', () => {
  it('en konverterklasse giver en advarsel, fordi kolonnetypen ikke kan afgøres', async () => {
    const m = await ef(`#nullable enable
      public class Item { public int Id {get;set;} public Uri Link {get;set;} = null!; }
      ${context(
        { Item: 'Items' },
        `modelBuilder.Entity<Item>().Property(i => i.Link).HasConversion(new UriToStringConverter());
        modelBuilder.Entity<Item>().Property(i => i.Id).HasConversion<NumberToStringConverter<int>>();`,
      )}`);
    expect(m.warnings).toEqual([
      'HasConversion(…) for Item uses a converter class; the column type is taken from the property type.',
      'HasConversion(…) for Item uses a converter class; the column type is taken from the property type.',
    ]);
  });
});

describe('EF Core: backing fields, private samlinger og skyggeegenskaber', () => {
  const ORDER = `#nullable enable
    public class Line { public int Id {get;set;} public string Name {get;set;} = ""; }
    public class Order {
      public int Id {get;set;}
      private readonly List<Line> _lines = new();
      public IReadOnlyCollection<Line> Lines => _lines.AsReadOnly();
      private string _secret = "";
    }`;

  it('en skrivebeskyttet samling med privat felt bliver en navigation med skygge-fremmednøgle', async () => {
    const m = await ef(`${ORDER}${context({ Order: 'Orders' })}`);
    expect(names(m)).toEqual(['Line', 'Orders']);
    expect(relation(m, 'Line', 'Orders').foreignKey?.columns).toEqual(['OrderId']);
    expect(columns(m, 'Orders')).toEqual(['Id']);
  });

  it('HasMany på navigationen med UsePropertyAccessMode og HasField giver ingen advarsel', async () => {
    const m = await ef(
      `${ORDER}${context(
        { Order: 'Orders' },
        `modelBuilder.Entity<Order>().HasMany(o => o.Lines).WithOne().HasForeignKey("OrderId").OnDelete(DeleteBehavior.Cascade);
       modelBuilder.Entity<Order>().Navigation(o => o.Lines).UsePropertyAccessMode(PropertyAccessMode.Field).HasField("_lines");`,
      )}`,
    );
    expect(relation(m, 'Line', 'Orders')).toMatchObject({ onDelete: 'Cascade' });
    expect(m.warnings).toEqual([]);
  });

  it('en navigation der kun findes som privat felt, sat op med HasMany<T>("felt")', async () => {
    const m = await ef(`#nullable enable
      public class Line { public int Id {get;set;} }
      public class Order { public int Id {get;set;} private readonly List<Line> _lines = new(); }
      ${context({ Order: 'Orders', Line: 'Lines' }, `modelBuilder.Entity<Order>().HasMany<Line>("_lines").WithOne().HasForeignKey("OrderId");`)}`);
    expect(relation(m, 'Lines', 'Orders').foreignKey?.columns).toEqual(['OrderId']);
  });

  it('Property("_felt") med HasColumnName gør et privat felt til en kolonne', async () => {
    const m = await ef(
      `${ORDER}${context(
        { Order: 'Orders' },
        `modelBuilder.Entity<Order>().Property<string>("_secret").HasColumnName("Secret").HasMaxLength(30);`,
      )}`,
    );
    expect(column(m, 'Orders', 'Secret')).toMatchObject({ type: 'varchar(30)', nullable: false });
  });

  it('en skyggeegenskab (Property<T>("navn")) bliver en kolonne', async () => {
    const m = await ef(`#nullable enable
      public class Item { public int Id {get;set;} }
      ${context({ Item: 'Items' }, `modelBuilder.Entity<Item>().Property<DateTime>("LastUpdated"); modelBuilder.Entity<Item>().Property<string?>("Tag").HasMaxLength(5);`)}`);
    expect(column(m, 'Items', 'LastUpdated')).toMatchObject({ type: 'datetime', nullable: false });
    expect(column(m, 'Items', 'Tag')).toMatchObject({ type: 'varchar(5)', nullable: true });
  });

  it('en skyggefremmednøgle får typen fra forælderens nøgle og er valgfri for en valgfri navigation', async () => {
    const m = await ef(`#nullable enable
      public class Owner { public Guid Id {get;set;} }
      public class Pet { public int Id {get;set;} public Owner? Owner {get;set;} }
      ${context({ Owner: 'Owners', Pet: 'Pets' })}`);
    expect(column(m, 'Pets', 'OwnerId')).toMatchObject({ type: 'uuid', nullable: true });
  });
});

describe('EF Core: sekvenser og nøglestrategier', () => {
  it('UseHiLo, HasSequence, ValueGenerated og UseIdentityColumn giver ingen advarsel, og nøglen vises', async () => {
    const m = await ef(`#nullable enable
      public class Item { public int Id {get;set;} public long Number {get;set;} }
      ${context(
        { Item: 'Items' },
        `modelBuilder.HasSequence<int>("ItemSeq").StartsAt(10).IncrementsBy(5);
         modelBuilder.Entity<Item>().Property(i => i.Id).UseHiLo("itemseq");
         modelBuilder.Entity<Item>().Property(i => i.Number).HasDefaultValueSql("NEXT VALUE FOR ItemSeq").ValueGeneratedOnAdd();
         modelBuilder.UseIdentityColumns();`,
      )}`);
    expect(column(m, 'Items', 'Id')).toMatchObject({ pk: true, type: 'int' });
    expect(column(m, 'Items', 'Number').type).toBe('bigint');
    expect(m.warnings).toEqual([]);
  });
});

describe('EF Core: kald der ikke påvirker tabelstrukturen', () => {
  const ITEM = `#nullable enable
    public class Item { public int Id {get;set;} public string Name {get;set;} = ""; public bool Deleted {get;set;} }`;

  it('HasQueryFilter, HasData, HasComment og ToView springes over uden advarsel', async () => {
    const m = await ef(
      `${ITEM}${context(
        { Item: 'Items' },
        `modelBuilder.Entity<Item>().HasQueryFilter(i => !i.Deleted);
       modelBuilder.Entity<Item>().HasData(new Item { Id = 1, Name = "a" });
       modelBuilder.Entity<Item>().Property(i => i.Name).HasComment("name").IsConcurrencyToken().IsUnicode(false);
       modelBuilder.Entity<Item>().HasIndex(i => i.Name).HasDatabaseName("IX_Name").HasFilter("[Deleted] = 0");`,
      )}`,
    );
    expect(m.warnings).toEqual([]);
    expect(names(m)).toEqual(['Items']);
  });

  it('ToView viser entiteten under visningens navn, og HasNoKey giver ingen nøgle', async () => {
    const m = await ef(
      `${ITEM}${context(
        { Item: 'Items' },
        `modelBuilder.Entity<Item>().HasNoKey().ToView("vw_Items");`,
      )}`,
    );
    expect(names(m)).toEqual(['vw_Items']);
    expect(table(m, 'vw_Items').attributes.some((a) => a.pk)).toBe(false);
    expect(m.warnings).toEqual([]);
  });

  it('Ignore og [NotMapped] udelader egenskaber, og [Keyless] giver ingen nøgle', async () => {
    const m = await ef(`#nullable enable
      [Keyless] public class Row { public int Id {get;set;} public string A {get;set;} = ""; [NotMapped] public string B {get;set;} = ""; public string C {get;set;} = ""; }
      ${context({ Row: 'Rows' }, `modelBuilder.Entity<Row>().Ignore(r => r.C);`)}`);
    expect(columns(m, 'Rows').sort()).toEqual(['A', 'Id']);
    expect(table(m, 'Rows').attributes.some((a) => a.pk)).toBe(false);
  });

  it('[Index(IsUnique = true)] og HasAlternateKey gør en kolonne unik', async () => {
    const m = await ef(`#nullable enable
      [Index(nameof(Email), IsUnique = true)]
      public class User { public int Id {get;set;} public string Email {get;set;} = ""; public string Code {get;set;} = ""; }
      ${context({ User: 'Users' }, `modelBuilder.Entity<User>().HasAlternateKey(u => u.Code);`)}`);
    expect(column(m, 'Users', 'Email').unique).toBe(true);
    expect(column(m, 'Users', 'Code').unique).toBe(true);
  });

  it('hjælpemetoder med en ModelBuilder-parameter (som UseIntegrationEventLogs) læses uden advarsel', async () => {
    const m = await ef(`#nullable enable
      public class Log { public Guid EventId {get;set;} public string Content {get;set;} = ""; }
      public static class LogExtensions { public static void UseLogs(this ModelBuilder builder) {
        builder.Entity<Log>(b => { b.ToTable("EventLog"); b.HasKey(e => e.EventId); }); } }
      ${context({}, `modelBuilder.UseLogs();`)}`);
    expect(names(m)).toEqual(['EventLog']);
    expect(m.warnings).toEqual([]);
  });

  it('et ukendt kald i en nested konfiguration giver en advarsel med entitetens navn', async () => {
    const m = await ef(`#nullable enable
      public class A { public int Id {get;set;} public B B {get;set;} = new(); }
      public class B { public int X {get;set;} }
      ${context({ A: 'As' }, `modelBuilder.Entity<A>().OwnsOne(a => a.B, b => { b.MakeItUp(); });`)}`);
    expect(m.warnings).toEqual(['Skipped unsupported configuration MakeItUp(…) for B.']);
  });
});

describe('EF Core: ASP.NET Identity', () => {
  it('IdentityDbContext<TUser> giver standardtabellerne, og brugerklassens egenskaber lægges i AspNetUsers', async () => {
    const m = await ef(`#nullable enable
      public class AppUser : IdentityUser { public string Nickname {get;set;} = ""; }
      public class Db : IdentityDbContext<AppUser> { }`);
    expect(names(m)).toEqual([
      'AspNetRoleClaims',
      'AspNetRoles',
      'AspNetUserClaims',
      'AspNetUserLogins',
      'AspNetUserRoles',
      'AspNetUserTokens',
      'AspNetUsers',
    ]);
    expect(columns(m, 'AspNetUsers')).toEqual(expect.arrayContaining(['Id', 'Email', 'Nickname']));
    expect(column(m, 'AspNetUsers', 'Id')).toMatchObject({ pk: true, type: 'text' });
    expect(relation(m, 'AspNetUserRoles', 'AspNetUsers').onDelete).toBe('Cascade');
  });

  it('nøgletypen kommer fra IdentityDbContext<TUser, TRole, TKey>', async () => {
    const m =
      await ef(`public class U : IdentityUser<Guid> {} public class R : IdentityRole<Guid> {}
      public class Db : IdentityDbContext<U, R, Guid> { }`);
    expect(column(m, 'AspNetUsers', 'Id').type).toBe('uuid');
    expect(column(m, 'AspNetUserRoles', 'RoleId').type).toBe('uuid');
  });
});
