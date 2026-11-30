// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { detectDialect, SQL_DIALECTS } from './sql/dialect';
import { toSql } from './sql/export';
import { fromSql } from './sql/import';
import { comparable, entity, shopDoc } from './test-utils';
import { attributesOf } from './entity';
import { validateErDiagram } from './validate';

/** Det SQL kan bære: alt om kolonnerne undtagen kommentarer; relationer uden tekst. */
const FIELDS = ['name', 'type', 'pk', 'fk', 'unique', 'nullable', 'default', 'relation'] as const;

describe('SQL-eksport', () => {
  it('SQL Server: [citering], ALTER TABLE for fremmednøgler', () => {
    const sql = toSql(shopDoc(), 'sqlserver');
    expect(sql).toContain(
      'CREATE TABLE customer (\n  id INT NOT NULL,\n  email VARCHAR(255) NOT NULL UNIQUE,',
    );
    expect(sql).toContain("  note TEXT DEFAULT '',\n  CONSTRAINT pk_customer PRIMARY KEY (id)\n);");
    expect(sql).toContain('  CONSTRAINT pk_order_line PRIMARY KEY (order_id, line_no)');
    expect(sql).toContain(
      'ALTER TABLE orders ADD CONSTRAINT fk_orders_customer_id FOREIGN KEY (customer_id) REFERENCES customer (id);',
    );
  });

  it('PostgreSQL citerer med "…", og generiske typer oversættes', () => {
    const doc = shopDoc();
    const renamed = {
      ...doc,
      nodes: doc.nodes.map((n) => (n.id === 'o' ? { ...n, text: 'order' } : n)),
    };
    const sql = toSql(renamed, 'postgresql');
    expect(sql).toContain('CREATE TABLE "order" (');
    expect(sql).toContain('ALTER TABLE "order" ADD CONSTRAINT');
    const sqlServer = toSql(renamed, 'sqlserver');
    expect(sqlServer).toContain('CREATE TABLE [order] (');
  });

  it('SQLite skriver fremmednøgler inde i CREATE TABLE', () => {
    const sql = toSql(shopDoc(), 'sqlite');
    expect(sql).not.toContain('ALTER TABLE');
    expect(sql).toContain(
      '  CONSTRAINT fk_orders_customer_id FOREIGN KEY (customer_id) REFERENCES customer (id)\n);',
    );
  });
});

describe('SQL-import', () => {
  it.each(SQL_DIALECTS)('%s: frem og tilbage uden tab af det SQL kan udtrykke', (dialect) => {
    const doc = shopDoc();
    const sql = toSql(doc, dialect);
    const back = fromSql(sql);
    expect(comparable(back.document, FIELDS, { label: false, cardinalities: false })).toEqual(
      comparable(doc, FIELDS, { label: false, cardinalities: false }),
    );
    expect(validateErDiagram(back.document)).toEqual([]);
    expect(toSql(back.document, dialect)).toBe(sql);
  });

  it('kardinaliteter udledes af NULL og UNIQUE; identificerende når nøglen er en del af primærnøglen', () => {
    const { document } = fromSql(`
      CREATE TABLE person (id INT PRIMARY KEY);
      CREATE TABLE passport (id INT PRIMARY KEY, person_id INT NOT NULL UNIQUE REFERENCES person(id));
      CREATE TABLE car (id INT PRIMARY KEY, owner_id INT NULL REFERENCES person(id));
      CREATE TABLE room (building_id INT REFERENCES person(id), no INT, PRIMARY KEY (building_id, no));
    `);
    const card = (child: string) =>
      document.edges
        .filter((e) => e.source === entity(document, child)?.id)
        .map((e) => [e.type, e.data.sourceCardinality, e.data.targetCardinality]);
    expect(card('passport')).toEqual([['er.non-identifying', 'zero-or-one', 'one']]);
    expect(card('car')).toEqual([['er.non-identifying', 'zero-or-more', 'zero-or-one']]);
    expect(card('room')).toEqual([['er.identifying', 'zero-or-more', 'one']]);
  });

  it('genkender dialekten og læser dens særtræk', () => {
    expect(detectDialect('CREATE TABLE [a] ([id] INT IDENTITY(1,1));\nGO')).toBe('sqlserver');
    expect(detectDialect('CREATE TABLE a (id SERIAL, data JSONB);')).toBe('postgresql');
    expect(detectDialect('CREATE TABLE a (id INTEGER PRIMARY KEY AUTOINCREMENT);')).toBe('sqlite');
    expect(detectDialect('CREATE TABLE a (id INT);')).toBeNull();
    const pg = fromSql(`CREATE TABLE IF NOT EXISTS public.users (
      id BIGSERIAL PRIMARY KEY,
      created timestamp with time zone NOT NULL DEFAULT now(),
      price numeric(10, 2) DEFAULT 0::numeric
    );`);
    expect(pg.document.metadata.title).toBe('Database (PostgreSQL)');
    expect(attributesOf(pg.document.nodes[0] ?? never())).toMatchObject([
      { name: 'id', type: 'BIGSERIAL', pk: true },
      { name: 'created', type: 'timestamp with time zone', nullable: false, default: 'now()' },
      { name: 'price', type: 'numeric(10, 2)', default: '0::numeric' },
    ]);
  });

  it('springer andre sætninger, kommentarer og GO over med advarsler', () => {
    const { document, warnings } = fromSql(`/* skema */
      CREATE TABLE a (id INT PRIMARY KEY); -- tabel a
      GO
      INSERT INTO a VALUES (1);
      CREATE INDEX ix_a ON a (id);
      CREATE VIEW v AS SELECT 1;
      ALTER TABLE a ADD COLUMN x INT;`);
    expect(document.nodes.map((n) => n.text)).toEqual(['a']);
    expect(warnings).toHaveLength(6);
  });

  it('er robust over for halvfærdig og ugyldig SQL', () => {
    const half = fromSql('CREATE TABLE a (id INT PRIMARY KEY, name VARCHAR(');
    expect(half.document.nodes.map((n) => n.text)).toEqual(['a']);
    const broken = fromSql(
      "CREATE TABLE b (id INT, CONSTRAINT x FOREIGN KEY (id) REFERENCES nowhere (id)); CREATE TABLE; SELECT 'x",
    );
    expect(broken.document.nodes.map((n) => n.text)).toEqual(['b']);
    expect(broken.warnings.length).toBeGreaterThanOrEqual(2);
    expect(() => fromSql('-- kun en kommentar')).toThrow();
    expect(() => fromSql('')).toThrow();
  });

  it('citerede navne i alle tre skrivemåder', () => {
    const { document } = fromSql('CREATE TABLE [Order Line] ("Qty" INT, `note` TEXT);');
    expect(document.nodes[0]?.text).toBe('Order Line');
    expect(attributesOf(document.nodes[0] ?? never()).map((a) => a.name)).toEqual(['Qty', 'note']);
  });
});

function never(): never {
  throw new Error('mangler');
}
