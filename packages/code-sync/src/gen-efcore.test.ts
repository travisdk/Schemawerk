// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { fromSql } from '@schemawerk/diagram-er';
import { describe, expect, it } from 'vitest';
import { generateEfCore } from './gen-efcore';

/** `onDelete` sættes på relationerne i rækkefølge (SQL-importen læser ikke ON DELETE). */
const gen = (sql: string, onDelete: readonly string[] = []) => {
  const doc = fromSql(sql).document;
  const edges = doc.edges.map((e, i) =>
    onDelete[i] ? { ...e, data: { ...e.data, onDelete: onDelete[i] } } : e,
  );
  return generateEfCore({ ...doc, edges }, { namespace: 'Shop' });
};
const contextText = (r: ReturnType<typeof gen>) =>
  r.files.find((f) => f.path.endsWith('DbContext.cs'))?.text ?? '';
const text = (r: ReturnType<typeof gen>, path: string) =>
  r.files.find((f) => f.path === path)?.text ?? '';

describe('generering: C# med EF Core', () => {
  const SQL = `CREATE TABLE venue (id INT PRIMARY KEY, name VARCHAR(50) NOT NULL);
    CREATE TABLE gig (id INT PRIMARY KEY,
      home_id INT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
      away_id INT REFERENCES venue(id) ON DELETE SET NULL);`;

  it('flere relationer til samme tabel får hver sin navigation, og parres med [InverseProperty]', () => {
    const r = gen(SQL);
    const gig = text(r, 'Gig.cs');
    expect(gig).toContain('public Venue Home { get; set; } = null!;');
    expect(gig).toContain('public Venue? Away { get; set; }');
    expect(gig).toContain('[InverseProperty(nameof(Venue.');
    const venue = text(r, 'Venue.cs');
    expect(venue.match(/ICollection<Gig>/g)).toHaveLength(2);
    expect(venue).toContain('[InverseProperty(nameof(Gig.Home))]');
  });

  it('sletteadfærd skrives med OnDelete i OnModelCreating', () => {
    const context = contextText(gen(SQL, ['Cascade', 'SetNull']));
    expect(context).toContain('.HasForeignKey(e => e.HomeId)');
    expect(context).toContain('.OnDelete(DeleteBehavior.Cascade)');
    expect(context).toContain('.OnDelete(DeleteBehavior.SetNull)');
  });

  it('en sammensat primærnøgle og sammensat fremmednøgle skrives med HasKey og anonyme typer', () => {
    const r = gen(`CREATE TABLE parent (a INT, b INT, PRIMARY KEY (a, b));
      CREATE TABLE child (id INT PRIMARY KEY, pa INT NOT NULL, pb INT NOT NULL, FOREIGN KEY (pa, pb) REFERENCES parent (a, b));`);
    const context = contextText(r);
    expect(context).toContain('.HasKey(e => new { e.A, e.B })');
    expect(context).toContain('.HasForeignKey(e => new { e.Pa, e.Pb })');
    expect(text(r, 'Parent.cs')).not.toContain('[Key]');
  });

  it('en tabel uden primærnøgle bliver [Keyless]', () => {
    expect(text(gen('CREATE TABLE log (message TEXT);'), 'Log.cs')).toContain('[Keyless]');
  });

  it('en simpel relation bruger [ForeignKey] og ingen fluent API', () => {
    const r = gen(
      `CREATE TABLE a (id INT PRIMARY KEY); CREATE TABLE b (id INT PRIMARY KEY, a_id INT NOT NULL REFERENCES a(id));`,
    );
    expect(text(r, 'B.cs')).toContain('[ForeignKey(nameof(A))]');
    expect(contextText(r)).not.toContain('HasOne');
  });

  it('indekser skrives med HasIndex, IsUnique, HasFilter og HasDatabaseName', () => {
    const r =
      gen(`CREATE TABLE item (id INT PRIMARY KEY, sku VARCHAR(20) NOT NULL, cat VARCHAR(20), rank_no INT);
      CREATE UNIQUE INDEX ux_item_cat_rank ON item (cat, rank_no) WHERE cat IS NOT NULL;
      CREATE INDEX ix_item_sku ON item (sku);
      CREATE UNIQUE INDEX ux_sku ON item (sku);`);
    const context = contextText(r);
    expect(context).toContain(
      'HasIndex(e => new { e.Cat, e.RankNo }).IsUnique().HasFilter("cat IS NOT NULL").HasDatabaseName("ux_item_cat_rank");',
    );
    expect(context).toContain('HasIndex(e => e.Sku).HasDatabaseName("ix_item_sku");');
    expect(context).toContain('HasIndex(e => e.Sku).IsUnique();');
    expect(r.warnings).toEqual([]);
  });

  it('anførselstegn og omvendt skråstreg i et filter escapes', () => {
    const r = gen(`CREATE TABLE t (id INT PRIMARY KEY, a TEXT);
      CREATE INDEX ix ON t (a) WHERE a <> 'x';`);
    expect(contextText(r)).toContain('.HasFilter("a <> \'x\'")');
  });
});
