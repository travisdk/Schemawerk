// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { column, columns, names, relation, snapshot, table } from './efcore-test-helpers';
import { createCodeImportService } from './service';
import { nodeWasm } from './test-utils';

/** En lille ModelSnapshot skrevet i samme form som `dotnet ef migrations add` laver den. */
const wrap = (body: string) => `
using System;
[DbContext(typeof(ShopContext))]
partial class ShopContextModelSnapshot : ModelSnapshot
{
    protected override void BuildModel(ModelBuilder modelBuilder)
    {
        modelBuilder.HasAnnotation("ProductVersion", "9.0.0");
        SqlServerModelBuilderExtensions.UseIdentityColumns(modelBuilder);
${body}
    }
}`;

const BASIC = wrap(`
        modelBuilder.Entity("Shop.Customer", b =>
            {
                b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
                b.Property<string>("Name").IsRequired().HasMaxLength(50).HasColumnType("nvarchar(50)");
                b.Property<string>("Note").HasColumnType("nvarchar(max)");
                b.Property<DateTime?>("Born").HasColumnType("datetime2");
                b.HasKey("Id");
                b.HasIndex("Name").IsUnique();
                b.ToTable("Customers", (string)null);
            });

        modelBuilder.Entity("Shop.Order", b =>
            {
                b.Property<int>("Id").HasColumnType("int");
                b.Property<int>("CustomerId").HasColumnType("int");
                b.Property<int?>("CouponId").HasColumnType("int");
                b.HasKey("Id");
                b.ToTable("Orders", (string)null);
            });

        modelBuilder.Entity("Shop.Coupon", b =>
            {
                b.Property<int>("Id").HasColumnType("int");
                b.HasKey("Id");
                b.ToTable("Coupons");
            });

        modelBuilder.Entity("Shop.Order", b =>
            {
                b.HasOne("Shop.Customer", "Customer")
                    .WithMany("Orders")
                    .HasForeignKey("CustomerId")
                    .OnDelete(DeleteBehavior.Cascade)
                    .IsRequired();
                b.HasOne("Shop.Coupon", null)
                    .WithMany()
                    .HasForeignKey("CouponId")
                    .OnDelete(DeleteBehavior.SetNull);
                b.Navigation("Customer");
            });
`);

describe('ModelSnapshot', () => {
  it('tabeller, kolonner, nøgler, typer og nullable læses fra snapshotten', async () => {
    const m = await snapshot(BASIC);
    expect(names(m)).toEqual(['Coupons', 'Customers', 'Orders']);
    expect(column(m, 'Customers', 'Id')).toMatchObject({ pk: true, type: 'int', nullable: false });
    expect(column(m, 'Customers', 'Name')).toMatchObject({
      type: 'nvarchar(50)',
      nullable: false,
      unique: true,
    });
    expect(column(m, 'Customers', 'Note').nullable).toBe(true);
    expect(column(m, 'Customers', 'Born').nullable).toBe(true);
    expect(m.warnings).toEqual([]);
  });

  it('relationer med fremmednøgle, sletteadfærd og kardinalitet', async () => {
    const m = await snapshot(BASIC);
    expect(relation(m, 'Orders', 'Customers')).toMatchObject({
      onDelete: 'Cascade',
      targetCardinality: 'one',
      foreignKey: { columns: ['CustomerId'], references: ['Id'] },
    });
    expect(relation(m, 'Orders', 'Coupons')).toMatchObject({
      onDelete: 'SetNull',
      targetCardinality: 'zero-or-one',
    });
  });

  it('owned i samme tabel får præfiks, og nøglen til ejeren er ikke en kolonne', async () => {
    const m = await snapshot(
      wrap(`
        modelBuilder.Entity("Shop.Order", b =>
            {
                b.Property<int>("Id").HasColumnType("int");
                b.HasKey("Id");
                b.ToTable("Orders");
            });
        modelBuilder.Entity("Shop.Order", b =>
            {
                b.OwnsOne("Shop.Address", "Ship", b1 =>
                    {
                        b1.Property<int>("OrderId").HasColumnType("int");
                        b1.Property<string>("City").HasColumnType("text");
                        b1.HasKey("OrderId");
                        b1.ToTable("Orders");
                        b1.WithOwner().HasForeignKey("OrderId");
                    });
                b.Navigation("Ship").IsRequired();
            });`),
    );
    expect(columns(m, 'Orders')).toEqual(['Id', 'Ship_City']);
  });

  it('OwnsMany er en egen tabel med fremmednøgle til ejeren', async () => {
    const m = await snapshot(
      wrap(`
        modelBuilder.Entity("Shop.Order", b =>
            {
                b.Property<int>("Id").HasColumnType("int");
                b.HasKey("Id");
                b.ToTable("Orders");
            });
        modelBuilder.Entity("Shop.Order", b =>
            {
                b.OwnsMany("Shop.Line", "Lines", b1 =>
                    {
                        b1.Property<int>("OrderId").HasColumnType("int");
                        b1.Property<int>("Id").HasColumnType("int");
                        b1.Property<string>("Text").HasColumnType("text");
                        b1.HasKey("OrderId", "Id");
                        b1.ToTable("OrderLines");
                        b1.WithOwner().HasForeignKey("OrderId");
                    });
            });`),
    );
    expect(names(m)).toEqual(['OrderLines', 'Orders']);
    expect(
      table(m, 'OrderLines')
        .attributes.filter((a) => a.pk)
        .map((a) => a.name),
    ).toEqual(['OrderId', 'Id']);
    expect(relation(m, 'OrderLines', 'Orders')).toMatchObject({
      foreignKey: { columns: ['OrderId'] },
    });
  });

  it('komplekse typer lægges som kolonner med præfiks', async () => {
    const m = await snapshot(
      wrap(`
        modelBuilder.Entity("Shop.Venue", b =>
            {
                b.Property<int>("Id").HasColumnType("int");
                b.ComplexProperty(typeof(Dictionary<string, object>), "Location", "Shop.Venue.Location#Location", b1 =>
                    {
                        b1.IsRequired();
                        b1.Property<string>("City").IsRequired().HasColumnType("nvarchar(max)");
                    });
                b.HasKey("Id");
                b.ToTable("Venues");
            });`),
    );
    expect(column(m, 'Venues', 'Location_City')).toMatchObject({
      nullable: false,
      type: 'nvarchar(max)',
    });
  });

  it('TPH: afledte typer deler rodens tabel, og discriminatoren er en kolonne', async () => {
    const m = await snapshot(
      wrap(`
        modelBuilder.Entity("Shop.Animal", b =>
            {
                b.Property<int>("Id").HasColumnType("int");
                b.Property<string>("Discriminator").IsRequired().HasMaxLength(13).HasColumnType("nvarchar(13)");
                b.HasKey("Id");
                b.ToTable("Animals");
                b.HasDiscriminator<string>("Discriminator").HasValue("Animal");
            });
        modelBuilder.Entity("Shop.Dog", b =>
            {
                b.HasBaseType("Shop.Animal");
                b.Property<string>("Breed").HasColumnType("text");
                b.HasDiscriminator().HasValue("Dog");
            });`),
    );
    expect(names(m)).toEqual(['Animals']);
    expect(columns(m, 'Animals').sort()).toEqual(['Breed', 'Discriminator', 'Id']);
    expect(column(m, 'Animals', 'Breed').nullable).toBe(true);
  });

  it('TPT: en afledt type med egen tabel får rodens nøgle', async () => {
    const m = await snapshot(
      wrap(`
        modelBuilder.Entity("Shop.Animal", b =>
            {
                b.Property<int>("Id").HasColumnType("int");
                b.HasKey("Id");
                b.ToTable("Animals");
                b.UseTptMappingStrategy();
            });
        modelBuilder.Entity("Shop.Dog", b =>
            {
                b.HasBaseType("Shop.Animal");
                b.Property<string>("Breed").HasColumnType("text");
                b.ToTable("Dogs");
            });`),
    );
    expect(names(m)).toEqual(['Animals', 'Dogs']);
    expect(columns(m, 'Dogs').sort()).toEqual(['Breed', 'Id']);
    expect(column(m, 'Dogs', 'Id').pk).toBe(true);
  });

  it('en koblingstabel til mange-til-mange er en almindelig entitet i snapshotten', async () => {
    const m = await snapshot(
      wrap(`
        modelBuilder.Entity("PostTag", b =>
            {
                b.Property<int>("PostsId").HasColumnType("int");
                b.Property<int>("TagsId").HasColumnType("int");
                b.HasKey("PostsId", "TagsId");
                b.ToTable("PostTag");
            });
        modelBuilder.Entity("Shop.Post", b => { b.Property<int>("Id").HasColumnType("int"); b.HasKey("Id"); b.ToTable("Posts"); });
        modelBuilder.Entity("Shop.Tag", b => { b.Property<int>("Id").HasColumnType("int"); b.HasKey("Id"); b.ToTable("Tags"); });
        modelBuilder.Entity("PostTag", b =>
            {
                b.HasOne("Shop.Post", null).WithMany().HasForeignKey("PostsId").OnDelete(DeleteBehavior.Cascade).IsRequired();
                b.HasOne("Shop.Tag", null).WithMany().HasForeignKey("TagsId").OnDelete(DeleteBehavior.Cascade).IsRequired();
            });`),
    );
    expect(relation(m, 'PostTag', 'Posts').identifying).toBe(true);
    expect(relation(m, 'PostTag', 'Tags').foreignKey?.columns).toEqual(['TagsId']);
  });

  it('UseHiLo i variabelform og Npgsql-kald giver ingen advarsel, og nøglen bevares', async () => {
    const m = await snapshot(
      wrap(`
        modelBuilder.HasSequence("itemseq").IncrementsBy(10);
        NpgsqlModelBuilderExtensions.UseIdentityByDefaultColumns(modelBuilder);
        modelBuilder.Entity("Shop.Item", b =>
            {
                var id = b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("integer");
                NpgsqlPropertyBuilderExtensions.UseHiLo(id, "itemseq");
                b.HasKey("Id");
                b.ToTable("Items");
            });`),
    );
    expect(column(m, 'Items', 'Id')).toMatchObject({ pk: true, type: 'integer' });
    expect(m.warnings).toEqual([]);
  });
});

describe('ModelSnapshot: kodeimport', () => {
  const service = createCodeImportService(nodeWasm);
  const files = [{ path: 'Migrations/ShopContextModelSnapshot.cs', text: BASIC }];

  it('analysen siger at der er en ModelSnapshot, og import kan vælge den som kilde', async () => {
    expect(await service.analyze(files)).toMatchObject({ hasModelSnapshot: true });
    const { document, warnings } = await service.import(files, {
      languages: ['csharp'],
      includePrivate: false,
      target: 'er',
      efSource: 'snapshot',
    });
    expect(document.nodes.map((n) => n.text).sort()).toEqual(['Coupons', 'Customers', 'Orders']);
    expect(warnings).toEqual([]);
  });

  it('snapshot som kilde uden en ModelSnapshot er en fejl', async () => {
    const plain = [{ path: 'A.cs', text: 'public class Db : DbContext { }' }];
    await expect(
      service.import(plain, {
        languages: ['csharp'],
        includePrivate: false,
        target: 'er',
        efSource: 'snapshot',
      }),
    ).rejects.toThrow(/ModelSnapshot/);
  });
});
