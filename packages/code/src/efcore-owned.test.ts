// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { column, columns, context, ef, names, relation, table } from './efcore-test-helpers';

const ADDRESS = `#nullable enable
public class Address { public string Street {get;set;} = ""; public string? City {get;set;} public Geo Geo {get;set;} = new(); }
public class Geo { public double Lat {get;set;} public double Lon {get;set;} }
public class Customer { public int Id {get;set;} public Address Home {get;set;} = new(); public Address? Work {get;set;} }
`;

describe('EF Core: owned types', () => {
  it('OwnsOne lægges som kolonner i ejerens tabel med præfiks', async () => {
    const m = await ef(
      `${ADDRESS}${context({ Customer: 'Customers' }, `modelBuilder.Entity<Customer>().OwnsOne(c => c.Home, a => { a.OwnsOne(x => x.Geo); });`)}`,
    );
    expect(names(m)).toEqual(['Customers']);
    expect(columns(m, 'Customers')).toEqual(
      expect.arrayContaining([
        'Id',
        'Home_Street',
        'Home_City',
        'Home_Geo_Lat',
        'Home_Geo_Lon',
        'Work_Street',
      ]),
    );
    expect(column(m, 'Customers', 'Home_Street')).toMatchObject({ type: 'text', nullable: false });
    expect(column(m, 'Customers', 'Home_City').nullable).toBe(true);
  });

  it('OwnsOne med lambda og kolonnenavn fra den indlejrede konfiguration', async () => {
    const m = await ef(
      `${ADDRESS}${context(
        { Customer: 'Customers' },
        `modelBuilder.Entity<Customer>().OwnsOne(c => c.Home, a => { a.Property(x => x.Street).HasColumnName("street_name").HasMaxLength(50); a.Ignore(x => x.Geo); });`,
      )}`,
    );
    expect(column(m, 'Customers', 'street_name')).toMatchObject({ type: 'varchar(50)' });
    expect(columns(m, 'Customers')).not.toContain('Home_Geo_Lat');
  });

  it('OwnsOne med egen tabel via ToTable: nøglen er fremmednøglen til ejeren', async () => {
    const m = await ef(
      `${ADDRESS}${context(
        { Customer: 'Customers' },
        `modelBuilder.Entity<Customer>().OwnsOne(c => c.Home, a => { a.ToTable("HomeAddresses"); a.Ignore(x => x.Geo); });`,
      )}`,
    );
    expect(names(m)).toEqual(['Customers', 'HomeAddresses']);
    expect(columns(m, 'HomeAddresses').sort()).toEqual(['City', 'CustomerId', 'Street']);
    expect(column(m, 'HomeAddresses', 'CustomerId')).toMatchObject({ pk: true, type: 'int' });
    expect(relation(m, 'HomeAddresses', 'Customers')).toMatchObject({
      identifying: true,
      sourceCardinality: 'zero-or-one',
      targetCardinality: 'one',
      onDelete: 'Cascade',
    });
  });

  it('OwnsMany er en egen tabel med fremmednøgle til ejeren og en egen nøgle', async () => {
    const m = await ef(`#nullable enable
      public class Line { public string Text {get;set;} = ""; public int Qty {get;set;} }
      public class Order { public int Id {get;set;} public List<Line> Lines {get;set;} = new(); }
      ${context({ Order: 'Orders' }, `modelBuilder.Entity<Order>().OwnsMany(o => o.Lines);`)}`);
    expect(names(m)).toEqual(['Order_Lines', 'Orders']);
    expect(columns(m, 'Order_Lines').sort()).toEqual(['Id', 'OrderId', 'Qty', 'Text']);
    expect(
      table(m, 'Order_Lines')
        .attributes.filter((a) => a.pk)
        .map((a) => a.name)
        .sort(),
    ).toEqual(['Id', 'OrderId']);
    expect(relation(m, 'Order_Lines', 'Orders')).toMatchObject({
      sourceCardinality: 'zero-or-more',
      identifying: true,
    });
  });

  it('OwnsMany med eget tabelnavn', async () => {
    const m = await ef(`#nullable enable
      public class Line { public string Text {get;set;} = ""; }
      public class Order { public int Id {get;set;} public List<Line> Lines {get;set;} = new(); }
      ${context({ Order: 'Orders' }, `modelBuilder.Entity<Order>().OwnsMany(o => o.Lines, l => { l.ToTable("OrderLines"); });`)}`);
    expect(names(m)).toEqual(['OrderLines', 'Orders']);
  });

  it('attributten [Owned] på typen gør den til kolonner i ejeren, uden konfiguration', async () => {
    const m = await ef(`#nullable enable
      [Owned] public class Money { public decimal Amount {get;set;} public string Currency {get;set;} = ""; }
      public class Product { public int Id {get;set;} public Money Price {get;set;} = new(); }
      ${context({ Product: 'Products' })}`);
    expect(names(m)).toEqual(['Products']);
    expect(columns(m, 'Products').sort()).toEqual(['Id', 'Price_Amount', 'Price_Currency']);
  });
});

describe('EF Core: komplekse typer', () => {
  it('ComplexProperty lægges som kolonner i ejerens tabel', async () => {
    const m = await ef(
      `${ADDRESS}${context({ Customer: 'Customers' }, `modelBuilder.Entity<Customer>().ComplexProperty(c => c.Home, a => { a.ComplexProperty(x => x.Geo); });`)}`,
    );
    expect(columns(m, 'Customers')).toEqual(
      expect.arrayContaining(['Home_Street', 'Home_City', 'Home_Geo_Lat']),
    );
    expect(names(m)).toEqual(['Customers']);
  });

  it('ComplexProperty med indlejret konfiguration (som i GigBooking)', async () => {
    const m = await ef(`#nullable enable
      public sealed record Location { public string Street {get;} = ""; public string CountryCode {get;} = ""; }
      public class Venue { public int Id {get;set;} public Location Location {get;set;} = null!; }
      public class VenueConfig : IEntityTypeConfiguration<Venue> {
        public void Configure(EntityTypeBuilder<Venue> builder) {
          builder.ComplexProperty(v => v.Location, loc => {
            loc.Property(l => l.Street).IsRequired();
            loc.Property(l => l.CountryCode).HasMaxLength(2).IsFixedLength().IsRequired();
          });
        }
      }
      ${context({ Venue: 'Venues' })}`);
    expect(column(m, 'Venues', 'Location_CountryCode')).toMatchObject({
      type: 'varchar(2)',
      nullable: false,
    });
    expect(column(m, 'Venues', 'Location_Street').nullable).toBe(false);
  });

  it('attributten [ComplexType] på typen', async () => {
    const m = await ef(`#nullable enable
      [ComplexType] public class Dimensions { public int Width {get;set;} public int Height {get;set;} }
      public class Box { public int Id {get;set;} public Dimensions Size {get;set;} = new(); }
      ${context({ Box: 'Boxes' })}`);
    expect(columns(m, 'Boxes').sort()).toEqual(['Id', 'Size_Height', 'Size_Width']);
  });
});
