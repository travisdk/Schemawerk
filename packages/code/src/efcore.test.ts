// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { buildEfModel } from './efcore';
import { csharpTypes, typesOf } from './test-helpers';
import { fixture } from './test-utils';

const model = async (source?: string) => {
  const types = source ? await csharpTypes(source) : await typesOf(fixture('efcore'));
  const result = buildEfModel(types, 'T');
  if (!result) throw new Error('no model');
  return result;
};
const entity = (m: Awaited<ReturnType<typeof model>>, name: string) => {
  const e = m.model.entities.find((x) => x.name === name);
  if (!e) throw new Error(`missing ${name}`);
  return e;
};
const column = (m: Awaited<ReturnType<typeof model>>, table: string, name: string) => {
  const a = entity(m, table).attributes.find((x) => x.name === name);
  if (!a) throw new Error(`missing ${table}.${name}`);
  return a;
};

describe('EF Core: entiteter og kolonner', () => {
  it('finder DbSet-entiteter og navngiver tabeller efter DbSet, [Table] og ToTable', async () => {
    const m = await model();
    expect(m.model.entities.map((e) => e.name).sort()).toEqual([
      'Customers',
      'OrderLines',
      'Orders',
      'categories',
      'products',
    ]);
  });

  it('datatyper, MaxLength, Required og nullable', async () => {
    const m = await model();
    expect(column(m, 'Customers', 'Name')).toMatchObject({ type: 'varchar(100)', nullable: false });
    expect(column(m, 'Customers', 'Email')).toMatchObject({ type: 'varchar(200)', nullable: true });
    expect(column(m, 'Orders', 'Total')).toMatchObject({ type: 'decimal', nullable: false });
    expect(column(m, 'products', 'unit_price')).toMatchObject({ type: 'decimal(10,2)' });
    expect(column(m, 'products', 'CategoryId')).toMatchObject({ type: 'int', nullable: true });
    expect(column(m, 'Customers', 'Registered').type).toBe('datetime');
  });

  it('primærnøgler: Id-konventionen, NavnId, [Key] og sammensat HasKey', async () => {
    const m = await model();
    expect(column(m, 'Customers', 'Id').pk).toBe(true);
    expect(column(m, 'Orders', 'OrderId').pk).toBe(true);
    expect(column(m, 'products', 'Sku').pk).toBe(true);
    expect(
      entity(m, 'OrderLines')
        .attributes.filter((a) => a.pk)
        .map((a) => a.name),
    ).toEqual(['OrderId', 'ProductId']);
  });
});

describe('EF Core: relationer', () => {
  it('konventionen: navigation + NavnId, med kardinaliteter ud fra påkrævet', async () => {
    const m = await model();
    const rel = m.model.relations.find((r) => r.source === 'Orders' && r.target === 'Customers');
    expect(rel).toMatchObject({ sourceCardinality: 'zero-or-more', targetCardinality: 'one' });
    expect(rel?.foreignKey).toEqual({
      side: 'source',
      columns: ['CustomerId'],
      references: ['Id'],
    });
  });

  it('[ForeignKey] og nullable fremmednøgle giver valgfri forælder', async () => {
    const rel = (await model()).model.relations.find((r) => r.source === 'products');
    expect(rel).toMatchObject({ target: 'categories', targetCardinality: 'zero-or-one' });
    expect(rel?.foreignKey?.columns).toEqual(['CategoryId']);
  });

  it('OnModelCreating: HasOne/WithMany/HasForeignKey/IsRequired og HasMany/WithOne', async () => {
    const m = await model();
    const lines = m.model.relations.filter((r) => r.source === 'OrderLines');
    expect(lines.map((r) => r.target).sort()).toEqual(['Orders', 'products']);
    expect(lines.every((r) => r.identifying)).toBe(true);
    expect(m.model.relations.filter((r) => r.target === 'categories')).toHaveLength(1);
  });

  it('kald uden betydning for strukturen springes over uden advarsel', async () => {
    const { warnings } = await model();
    expect(warnings).toEqual([]);
  });

  it('et ukendt kald der kan påvirke strukturen giver en advarsel', async () => {
    const m = await model(`
      public class Db : DbContext { public DbSet<A> As {get;set;}
        protected override void OnModelCreating(ModelBuilder b) { b.Entity<A>().HasGeneratedShape(1); } }
      public class A { public int Id {get;set;} }`);
    expect(m.warnings).toEqual(['Skipped unsupported configuration HasGeneratedShape(…) for A.']);
  });

  it('en-til-en, skygge-fremmednøgle og mange-til-mange', async () => {
    const m = await model(`
      public class Db : DbContext { public DbSet<A> As {get;set;} public DbSet<B> Bs {get;set;} public DbSet<Post> Posts {get;set;} public DbSet<Tag> Tags {get;set;} }
      public class A { public int Id {get;set;} public B? B {get;set;} }
      public class B { public int Id {get;set;} public int AId {get;set;} public A A {get;set;} = null!; }
      public class Post { public int Id {get;set;} public List<Tag> Tags {get;set;} = new(); }
      public class Tag { public int Id {get;set;} public List<Post> Posts {get;set;} = new(); }`);
    expect(m.model.relations.find((r) => r.source === 'Bs')).toMatchObject({
      sourceCardinality: 'zero-or-one',
      targetCardinality: 'one',
    });
    const join = m.model.entities.find((e) => e.name === 'PostTag');
    expect(join?.attributes.map((a) => a.name)).toEqual(['PostsId', 'TagsId']);
    expect(m.warnings).toEqual([]);
  });

  it('uden DbContext er der ingen EF Core-model', () => {
    expect(buildEfModel([], 'T')).toBeNull();
  });

  it('fluent API: HasMaxLength, IsRequired, HasColumnName og unikt indeks', async () => {
    const m = await model(`
      public class Db : DbContext { public DbSet<U> Us {get;set;}
        protected override void OnModelCreating(ModelBuilder b) {
          b.Entity<U>(e => { e.HasKey(u => u.Code); e.Property(u => u.Name).HasMaxLength(30).IsRequired().HasColumnName("full_name"); e.HasIndex(u => u.Mail).IsUnique(); });
        } }
      public class U { public string Code {get;set;} = ""; public string? Name {get;set;} public string? Mail {get;set;} }`);
    expect(column(m, 'Us', 'Code').pk).toBe(true);
    expect(column(m, 'Us', 'full_name')).toMatchObject({ type: 'varchar(30)', nullable: false });
    expect(column(m, 'Us', 'Mail').unique).toBe(true);
  });
});
