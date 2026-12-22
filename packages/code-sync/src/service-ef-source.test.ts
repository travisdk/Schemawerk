// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createCodeImportService } from './service';
import { nodeWasm } from './test-utils';

const importer = createCodeImportService(nodeWasm);

const CONTEXT = `
public class Customer { public int Id {get;set;} public string Name {get;set;} = ""; }
public class Db : DbContext { public DbSet<Customer> Customers { get; set; } }`;

const SNAPSHOT = `
partial class DbModelSnapshot : ModelSnapshot
{
  protected override void BuildModel(ModelBuilder modelBuilder)
  {
    modelBuilder.Entity("Shop.Customer", b =>
      {
        b.Property<int>("Id").HasColumnType("int");
        b.Property<string>("Name").IsRequired().HasColumnType("nvarchar(max)");
        b.HasKey("Id");
        b.ToTable("Clients");
      });
  }
}`;

const PROJECT =
  '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><Nullable>enable</Nullable></PropertyGroup></Project>';
const BOTH = [
  { path: 'A/Db.cs', text: CONTEXT },
  { path: 'A/Migrations/DbModelSnapshot.cs', text: SNAPSHOT },
  { path: 'A/A.csproj', text: PROJECT },
];

const tables = async (
  files: typeof BOTH,
  efSource?: 'context' | 'snapshot',
): Promise<{ tables: string[]; warnings: readonly string[] }> => {
  const r = await importer.import(files, {
    languages: ['csharp'],
    includePrivate: false,
    target: 'er',
    ...(efSource ? { efSource } : {}),
  });
  return { tables: r.document.nodes.map((n) => n.text), warnings: r.warnings };
};

describe('kodeimport: ModelSnapshot er forvalgt', () => {
  it('uden valg læses ModelSnapshot, når filerne har en, med en forklaring', async () => {
    const r = await tables(BOTH);
    expect(r.tables).toEqual(['Clients']);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('ModelSnapshot, the most precise source');
  });

  it('DbContext kan stadig vælges, og et eksplicit valg giver ingen forklaring', async () => {
    expect(await tables(BOTH, 'context')).toEqual({ tables: ['Customers'], warnings: [] });
    expect(await tables(BOTH, 'snapshot')).toEqual({ tables: ['Clients'], warnings: [] });
  });

  it('uden en ModelSnapshot læses DbContext som før', async () => {
    const files = BOTH.filter((f) => !f.path.includes('Snapshot'));
    expect(await tables(files)).toEqual({ tables: ['Customers'], warnings: [] });
  });

  it('en ModelSnapshot uden DbContext bruges uden forklaring', async () => {
    const files = BOTH.filter((f) => f.path.includes('Snapshot') || f.path.endsWith('.csproj'));
    expect(await tables(files)).toEqual({ tables: ['Clients'], warnings: [] });
  });
});
