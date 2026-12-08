// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { formatIndex } from '@schemawerk/diagram-er';
import { describe, expect, it } from 'vitest';
import { column, context, ef, snapshot, table } from './efcore-test-helpers';

const indexes = (m: Parameters<typeof table>[0], name: string) =>
  (table(m, name).indexes ?? []).map(formatIndex).sort();

const PRODUCT = `#nullable enable
  public class Product { public int Id {get;set;} public string Sku {get;set;} = ""; public string? Barcode {get;set;}
    public string Category {get;set;} = ""; public int Rank {get;set;} public int Stock {get;set;} public Code Code {get;set;} = new(); }
  public class Code { public string Value {get;set;} = ""; public string? Region {get;set;} }`;

describe('EF Core: indekser fra DbContext', () => {
  it('HasIndex med flere kolonner, IsUnique, HasFilter og HasDatabaseName', async () => {
    const m = await ef(
      `${PRODUCT}${context(
        { Product: 'Products' },
        `modelBuilder.Entity<Product>().HasIndex(p => new { p.Category, p.Rank });
       modelBuilder.Entity<Product>().HasIndex(p => new { p.Category, p.Stock }).IsUnique().HasDatabaseName("UX_Cat_Stock");
       modelBuilder.Entity<Product>().HasIndex(p => p.Barcode).IsUnique().HasFilter("[Barcode] IS NOT NULL");
       modelBuilder.Entity<Product>().HasIndex(p => p.Stock).HasFilter("[Stock] > 0");
       modelBuilder.Entity<Product>().HasIndex(p => p.Rank);`,
      )}`,
    );
    expect(indexes(m, 'Products')).toEqual(
      [
        'IX (Category, Rank)',
        'UQ UX_Cat_Stock (Category, Stock)',
        'UQ (Barcode) WHERE [Barcode] IS NOT NULL',
        'IX (Stock) WHERE [Stock] > 0',
        'IX (Rank)',
      ].sort(),
    );
  });

  it('HasIndex med navn som andet argument, og IsUnique(false)', async () => {
    const m = await ef(
      `${PRODUCT}${context(
        { Product: 'Products' },
        `modelBuilder.Entity<Product>().HasIndex(p => new { p.Category, p.Rank }, "IX_Named").IsUnique(false);`,
      )}`,
    );
    expect(indexes(m, 'Products')).toEqual(['IX IX_Named (Category, Rank)']);
  });

  it('et unikt indeks på én kolonne uden filter er kolonnens UQ', async () => {
    const m = await ef(
      `${PRODUCT}${context(
        { Product: 'Products' },
        `modelBuilder.Entity<Product>().HasIndex(p => p.Sku).IsUnique();`,
      )}`,
    );
    expect(column(m, 'Products', 'Sku').unique).toBe(true);
    expect(indexes(m, 'Products')).toEqual([]);
  });

  it('[Index] med flere kolonner, IsUnique og Name, også flere på samme klasse', async () => {
    const m = await ef(`#nullable enable
      [Index(nameof(A), nameof(B), IsUnique = true, Name = "UX_AB")]
      [Index(nameof(B))]
      public class T { public int Id {get;set;} public int A {get;set;} public int B {get;set;} }
      ${context({ T: 'Ts' })}`);
    expect(indexes(m, 'Ts')).toEqual(['IX (B)', 'UQ UX_AB (A, B)']);
  });

  it('indekset bruger kolonnenavnet fra HasColumnName', async () => {
    const m = await ef(
      `${PRODUCT}${context(
        { Product: 'Products' },
        `modelBuilder.Entity<Product>().Property(p => p.Category).HasColumnName("cat");
       modelBuilder.Entity<Product>().HasIndex(p => new { p.Category, p.Rank });`,
      )}`,
    );
    expect(indexes(m, 'Products')).toEqual(['IX (cat, Rank)']);
  });

  it('sammensat HasAlternateKey bliver et unikt indeks', async () => {
    const m = await ef(
      `${PRODUCT}${context(
        { Product: 'Products' },
        `modelBuilder.Entity<Product>().HasAlternateKey(p => new { p.Category, p.Rank });`,
      )}`,
    );
    expect(indexes(m, 'Products')).toEqual(['UQ (Category, Rank)']);
  });

  it('indeks i en owned type i samme tabel får kolonnenavnet med præfiks', async () => {
    const m = await ef(
      `${PRODUCT}${context(
        { Product: 'Products' },
        `modelBuilder.Entity<Product>().OwnsOne(p => p.Code, c => { c.HasIndex(x => new { x.Value, x.Region }).IsUnique(); });`,
      )}`,
    );
    expect(indexes(m, 'Products')).toEqual(['UQ (Code_Value, Code_Region)']);
  });

  it('indeks på en basetype i TPH ligger i den fælles tabel, i TPC i hver konkret tabel', async () => {
    const source = (strategy: string) => `#nullable enable
      public abstract class Shape { public int Id {get;set;} public string Label {get;set;} = ""; }
      public class Circle : Shape { public double R {get;set;} }
      public class Square : Shape { public double S {get;set;} }
      ${context(
        { Shape: 'Shapes', Circle: 'Circles', Square: 'Squares' },
        `modelBuilder.Entity<Shape>().${strategy}; modelBuilder.Entity<Shape>().HasIndex(s => s.Label);
         modelBuilder.Entity<Circle>().HasIndex(s => s.R);`,
      )}`;
    const tph = await ef(source('UseTphMappingStrategy()'));
    expect(indexes(tph, 'Shapes')).toEqual(['IX (Label)', 'IX (R)']);
    const tpc = await ef(source('UseTpcMappingStrategy()'));
    expect(indexes(tpc, 'Circles')).toEqual(['IX (Label)', 'IX (R)']);
    expect(indexes(tpc, 'Squares')).toEqual(['IX (Label)']);
  });

  it('EF Cores automatiske indeks på fremmednøgler vises ikke, men egne indekser på dem gør', async () => {
    const m = await ef(`#nullable enable
      public class Customer { public int Id {get;set;} public List<Order> Orders {get;set;} = new(); }
      public class Order { public int Id {get;set;} public int CustomerId {get;set;} public Customer Customer {get;set;} = null!; public int Number {get;set;} }
      ${context(
        { Customer: 'Customers', Order: 'Orders' },
        `modelBuilder.Entity<Order>().HasIndex(o => o.CustomerId);
         modelBuilder.Entity<Order>().HasIndex(o => new { o.CustomerId, o.Number }).IsUnique();`,
      )}`);
    expect(indexes(m, 'Orders')).toEqual(['UQ (CustomerId, Number)']);
  });
});

describe('EF Core: indekser fra ModelSnapshot', () => {
  const wrap = (body: string) => `
    partial class ShopContextModelSnapshot : ModelSnapshot
    {
      protected override void BuildModel(ModelBuilder modelBuilder)
      {
        modelBuilder.Entity("Shop.Product", b =>
          {
            b.Property<int>("Id").HasColumnType("int");
            b.Property<string>("Category").IsRequired().HasColumnType("nvarchar(450)");
            b.Property<int>("Rank").HasColumnType("int");
            b.Property<string>("Barcode").HasColumnType("nvarchar(450)");
            b.HasKey("Id");
            ${body}
            b.ToTable("Products");
          });
      }
    }`;

  it('HasIndex("A", "B") med IsUnique, HasFilter og HasDatabaseName', async () => {
    const m = await snapshot(
      wrap(`b.HasIndex("Category", "Rank");
        b.HasIndex("Category", "Barcode").IsUnique().HasDatabaseName("UX_CB").HasFilter("[Barcode] IS NOT NULL");
        b.HasIndex("Barcode").IsUnique().HasFilter("[Barcode] IS NOT NULL");`),
    );
    expect(indexes(m, 'Products')).toEqual(
      [
        'IX (Category, Rank)',
        'UQ UX_CB (Category, Barcode) WHERE [Barcode] IS NOT NULL',
        'UQ (Barcode) WHERE [Barcode] IS NOT NULL',
      ].sort(),
    );
  });

  it('et ikke-filtreret unikt indeks på én kolonne bliver kolonnens UQ', async () => {
    const m = await snapshot(wrap(`b.HasIndex("Category").IsUnique();`));
    expect(column(m, 'Products', 'Category').unique).toBe(true);
    expect(indexes(m, 'Products')).toEqual([]);
  });
});
