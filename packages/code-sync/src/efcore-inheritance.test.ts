// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { column, columns, context, ef, names, relation, table } from './efcore-test-helpers';

const MODEL = `#nullable enable
public abstract class Animal { public int Id {get;set;} public string Name {get;set;} = ""; }
public class Dog : Animal { public string Breed {get;set;} = ""; }
public class Cat : Animal { public int Lives {get;set;} }
`;

describe('EF Core: arv', () => {
  it('TPH: én tabel med alle kolonner, en discriminator, og afledte kolonner er valgfrie', async () => {
    const m = await ef(`${MODEL}${context({ Animal: 'Animals', Dog: 'Dogs', Cat: 'Cats' })}`);
    expect(names(m)).toEqual(['Animals']);
    expect(columns(m, 'Animals').sort()).toEqual(['Breed', 'Discriminator', 'Id', 'Lives', 'Name']);
    expect(column(m, 'Animals', 'Id').pk).toBe(true);
    expect(column(m, 'Animals', 'Breed').nullable).toBe(true);
    expect(column(m, 'Animals', 'Lives').nullable).toBe(true);
    expect(column(m, 'Animals', 'Name').nullable).toBe(false);
    expect(column(m, 'Animals', 'Discriminator')).toMatchObject({ type: 'text', nullable: false });
  });

  it('TPH: HasDiscriminator med eget navn og type, HasValue springes over uden advarsel', async () => {
    const m = await ef(
      `${MODEL}${context(
        { Animal: 'Animals', Dog: 'Dogs' },
        `modelBuilder.Entity<Animal>().HasDiscriminator<int>("Kind").HasValue<Animal>(0).HasValue<Dog>(1);`,
      )}`,
    );
    expect(column(m, 'Animals', 'Kind')).toMatchObject({ type: 'int', nullable: false });
    expect(m.warnings).toEqual([]);
  });

  it('TPH: en afledt type uden DbSet findes via HasBaseType og får sine kolonner i rodens tabel', async () => {
    const m = await ef(
      `${MODEL}${context(
        { Animal: 'Animals' },
        `modelBuilder.Entity<Dog>().HasBaseType<Animal>();`,
      )}`,
    );
    expect(columns(m, 'Animals')).toContain('Breed');
    expect(columns(m, 'Animals')).not.toContain('Lives');
  });

  it('TPT: UseTptMappingStrategy giver en tabel pr. type, og de afledte deler rodens nøgle', async () => {
    const m = await ef(
      `${MODEL}${context(
        { Animal: 'Animals', Dog: 'Dogs', Cat: 'Cats' },
        `modelBuilder.Entity<Animal>().UseTptMappingStrategy();
         modelBuilder.Entity<Dog>().ToTable("Dogs"); modelBuilder.Entity<Cat>().ToTable("Cats");`,
      )}`,
    );
    expect(names(m)).toEqual(['Animals', 'Cats', 'Dogs']);
    expect(columns(m, 'Animals').sort()).toEqual(['Id', 'Name']);
    expect(columns(m, 'Dogs').sort()).toEqual(['Breed', 'Id']);
    expect(column(m, 'Dogs', 'Id').pk).toBe(true);
    expect(relation(m, 'Dogs', 'Animals')).toMatchObject({
      identifying: true,
      sourceCardinality: 'zero-or-one',
      targetCardinality: 'one',
    });
  });

  it('TPT: ToTable på de afledte typer alene er nok til at vælge TPT', async () => {
    const m = await ef(
      `${MODEL}${context(
        { Animal: 'Animals', Dog: 'Dogs' },
        `modelBuilder.Entity<Dog>().ToTable("Hounds");`,
      )}`,
    );
    expect(names(m)).toEqual(['Animals', 'Hounds']);
  });

  it('TPC: hver konkret type får en tabel med alle kolonner, og den abstrakte har ingen', async () => {
    const m = await ef(
      `${MODEL}${context(
        { Animal: 'Animals', Dog: 'Dogs', Cat: 'Cats' },
        `modelBuilder.Entity<Animal>().UseTpcMappingStrategy();`,
      )}`,
    );
    expect(names(m)).toEqual(['Cats', 'Dogs']);
    expect(columns(m, 'Dogs').sort()).toEqual(['Breed', 'Id', 'Name']);
    expect(columns(m, 'Cats').sort()).toEqual(['Id', 'Lives', 'Name']);
    expect(column(m, 'Dogs', 'Id').pk).toBe(true);
  });

  it('en relation til en TPH-type bruger rodens tabel, og FK på en afledt type er valgfri', async () => {
    const m = await ef(`
      public class Owner { public int Id {get;set;} public List<Animal> Pets {get;set;} = new(); }
      public class Animal { public int Id {get;set;} }
      public class Dog : Animal { public int? OwnerId {get;set;} public Owner? Owner {get;set;} }
      ${context({ Owner: 'Owners', Animal: 'Animals', Dog: 'Dogs' })}`);
    expect(names(m)).toEqual(['Animals', 'Owners']);
    expect(relation(m, 'Animals', 'Owners').foreignKey?.columns).toEqual(['OwnerId']);
    expect(table(m, 'Animals').attributes.find((a) => a.name === 'OwnerId')?.nullable).toBe(true);
  });

  it('en baseklasse uden DbSet eller konfiguration er ikke en entitet, men giver sine egenskaber', async () => {
    const m = await ef(`
      public abstract class Base { public int Id {get;set;} public DateTime Created {get;set;} }
      public class Item : Base { public string Name {get;set;} = ""; }
      ${context({ Item: 'Items' })}`);
    expect(names(m)).toEqual(['Items']);
    expect(columns(m, 'Items').sort()).toEqual(['Created', 'Id', 'Name']);
  });

  it('en generisk baseklasse får sin typeparameter bundet', async () => {
    const m = await ef(`
      public abstract class Entity<TId> { public TId Id {get;set;} = default!; }
      public class Item : Entity<Guid> { public string Name {get;set;} = ""; }
      ${context({ Item: 'Items' })}`);
    expect(column(m, 'Items', 'Id')).toMatchObject({ type: 'uuid', pk: true });
  });
});
