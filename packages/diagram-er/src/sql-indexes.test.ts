// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { documentToModel, type ErModel } from './model';
import { fromMermaidEr, toMermaidEr } from './mermaid';
import { fromPlantUmlEr, toPlantUmlEr } from './plantuml';
import { SQL_DIALECTS } from './sql/dialect';
import { toSql } from './sql/export';
import { fromSql } from './sql/import';
import { modelToDocument } from './model';
import { emptyAttribute } from './entity';
import { formatIndex, indexesOf, parseIndexLine } from './indexes';

/** Værdien, eller en fejl i testen hvis den mangler. */
function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('mangler');
  return value;
}

const col = (name: string, nullable = true) => ({ ...emptyAttribute(name, 'int'), nullable });

const MODEL: ErModel = {
  title: 'Indekser',
  entities: [
    { name: 'Customer', attributes: [{ ...col('Id', false), pk: true }] },
    {
      name: 'Orders',
      attributes: [
        { ...col('Id', false), pk: true },
        col('CustomerId', false),
        col('Ref'),
        col('Code'),
      ],
      indexes: [
        {
          name: 'IX_Orders_CustomerId_Ref',
          columns: ['CustomerId', 'Ref'],
          unique: true,
          filter: null,
        },
        { name: null, columns: ['Code'], unique: true, filter: 'Code IS NOT NULL' },
        { name: null, columns: ['Ref'], unique: false, filter: null },
        { name: null, columns: ['Code'], unique: false, filter: null },
      ],
    },
  ],
  relations: [
    {
      source: 'Orders',
      target: 'Customer',
      sourceCardinality: 'zero-or-more',
      targetCardinality: 'one',
      identifying: false,
      label: '',
      onDelete: 'Cascade',
      foreignKey: { side: 'source', columns: ['CustomerId'], references: ['Id'] },
    },
  ],
};

describe('indekser i modellen', () => {
  it('et unikt indeks på én kolonne uden filter bliver kolonnens UQ', () => {
    const doc = modelToDocument({
      ...MODEL,
      entities: [
        {
          name: 'T',
          attributes: [col('A'), col('B')],
          indexes: [
            { name: 'ix', columns: ['A'], unique: true, filter: null },
            { name: null, columns: ['A', 'B'], unique: false, filter: null },
          ],
        },
      ],
      relations: [],
    });
    const node = doc.nodes[0];
    expect(node?.data.attributes).toMatchObject([{ name: 'A', unique: true }, { name: 'B' }]);
    expect(indexesOf(must(node)).map(formatIndex)).toEqual(['IX (A, B)']);
  });

  it('filtrerede unikke indekser og sammensatte indekser bevares', () => {
    const model = documentToModel(modelToDocument(MODEL));
    const orders = model.entities.find((e) => e.name === 'Orders');
    expect(orders?.indexes?.map(formatIndex)).toEqual([
      'UQ IX_Orders_CustomerId_Ref (CustomerId, Ref)',
      'UQ (Code) WHERE Code IS NOT NULL',
      'IX (Ref)',
      'IX (Code)',
    ]);
  });
});

describe('indekser i SQL', () => {
  it.each(SQL_DIALECTS)('%s: CREATE INDEX frem og tilbage', (dialect) => {
    const sql = toSql(modelToDocument(MODEL), dialect);
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX \S*IX_Orders_CustomerId_Ref\S* ON Orders \(CustomerId, Ref\);/,
    );
    expect(sql).toMatch(/CREATE UNIQUE INDEX \S+ ON Orders \(Code\) WHERE Code IS NOT NULL;/);
    expect(sql).toMatch(/CREATE INDEX \S+ ON Orders \(Ref\);/);
    const back = documentToModel(fromSql(sql).document);
    const orders = back.entities.find((e) => e.name === 'Orders');
    expect(orders?.indexes?.map(formatIndex)).toEqual([
      'UQ IX_Orders_CustomerId_Ref (CustomerId, Ref)',
      'UQ ux_orders_code (Code) WHERE Code IS NOT NULL',
      'IX ix_orders_ref (Ref)',
      'IX ix_orders_code (Code)',
    ]);
  });

  it('læser CREATE INDEX i alle tre dialekter, også med WHERE, INCLUDE og citering', () => {
    const { document, warnings } = fromSql(`
      CREATE TABLE [dbo].[T] ([A] INT, [B] INT, [C] INT);
      CREATE UNIQUE NONCLUSTERED INDEX [IX_T_A_B] ON [dbo].[T] ([A] ASC, [B] DESC) INCLUDE ([C]) WHERE [A] IS NOT NULL WITH (FILLFACTOR = 80);
      CREATE INDEX IF NOT EXISTS "ix_c" ON "T" USING btree ("C");
      CREATE UNIQUE INDEX ux_b ON T (B) WHERE B > 0;
      CREATE INDEX ix_expr ON T (lower(C));
      CREATE INDEX ix_x ON Missing (a);`);
    const node = must(document.nodes[0]);
    expect(indexesOf(node).map(formatIndex)).toEqual([
      'UQ IX_T_A_B (A, B) WHERE [A] IS NOT NULL',
      'IX ix_c (C)',
      'UQ ux_b (B) WHERE B > 0',
    ]);
    expect(warnings).toEqual([
      expect.stringContaining('uses an expression'),
      expect.stringContaining('unknown table Missing'),
    ]);
  });

  it('en unik begrænsning på flere kolonner bliver et unikt indeks, og på én kolonne UQ', () => {
    const { document } = fromSql(
      'CREATE TABLE t (a INT, b INT, c INT, UNIQUE (a, b), CONSTRAINT u UNIQUE (c)); CREATE UNIQUE INDEX ux ON t (b);',
    );
    const node = must(document.nodes[0]);
    expect(indexesOf(node).map(formatIndex)).toEqual(['UQ (a, b)']);
    expect(node.data.attributes).toMatchObject([{}, { unique: true }, { unique: true }]);
  });
});

describe('sletteadfærd i SQL', () => {
  const sql = (clause: string) => `CREATE TABLE p (id INT PRIMARY KEY);
    CREATE TABLE c (id INT PRIMARY KEY, p_id INT, CONSTRAINT fk FOREIGN KEY (p_id) REFERENCES p (id) ${clause});`;
  const behavior = (clause: string) => fromSql(sql(clause)).document.edges[0]?.data.onDelete;

  it.each([
    ['ON DELETE CASCADE', 'Cascade'],
    ['ON DELETE SET NULL', 'SetNull'],
    ['ON DELETE SET DEFAULT', 'SetDefault'],
    ['ON DELETE RESTRICT', 'Restrict'],
    ['ON DELETE NO ACTION', 'NoAction'],
    ['ON UPDATE CASCADE ON DELETE SET NULL', 'SetNull'],
    ['ON DELETE CASCADE ON UPDATE NO ACTION', 'Cascade'],
  ])('%s → %s', (clause, expected) => {
    expect(behavior(clause)).toBe(expected);
  });

  it('uden ON DELETE er der ingen sletteadfærd', () => {
    expect(behavior('')).toBeUndefined();
  });

  it('kolonnens REFERENCES læses også, og ON UPDATE giver én samlet advarsel', () => {
    const { document, warnings } = fromSql(`CREATE TABLE p (id INT PRIMARY KEY);
      CREATE TABLE c (id INT, p_id INT REFERENCES p (id) ON DELETE CASCADE ON UPDATE SET NULL NOT NULL);
      CREATE TABLE d (id INT, p_id INT REFERENCES p (id) ON UPDATE CASCADE);`);
    expect(document.edges.map((e) => e.data.onDelete)).toEqual(['Cascade', undefined]);
    expect(warnings).toEqual([
      'ON UPDATE actions on 2 foreign key(s) are not supported and were skipped',
    ]);
    expect(document.nodes.find((n) => n.text === 'c')?.data.attributes).toMatchObject([
      {},
      { name: 'p_id', nullable: false },
    ]);
  });

  it('vises på relationen når den afviger fra standarden', () => {
    const edge = fromSql(sql('ON DELETE SET NULL')).document.edges[0];
    expect(edge?.data.label).toBe('on delete SetNull');
  });

  it.each(SQL_DIALECTS)('%s: eksport og import giver samme sletteadfærd', (dialect) => {
    const out = toSql(modelToDocument(MODEL), dialect);
    expect(out).toContain('ON DELETE CASCADE');
    expect(fromSql(out).document.edges[0]?.data.onDelete).toBe('Cascade');
  });

  it('Restrict skrives som NO ACTION i SQL Server og RESTRICT ellers', () => {
    const doc = modelToDocument({
      ...MODEL,
      relations: [{ ...must(MODEL.relations[0]), onDelete: 'Restrict' }],
    });
    expect(toSql(doc, 'sqlserver')).toContain('ON DELETE NO ACTION');
    expect(toSql(doc, 'postgresql')).toContain('ON DELETE RESTRICT');
    const client = modelToDocument({
      ...MODEL,
      relations: [{ ...must(MODEL.relations[0]), onDelete: 'ClientSetNull' }],
    });
    expect(toSql(client, 'sqlite')).not.toContain('ON DELETE');
  });
});

describe('indekser i Mermaid og PlantUML', () => {
  const doc = modelToDocument(MODEL);
  const indexes = (d: ReturnType<typeof modelToDocument>) =>
    indexesOf(must(d.nodes.find((n) => n.text === 'Orders'))).map(formatIndex);
  const expected = [
    'UQ IX_Orders_CustomerId_Ref (CustomerId, Ref)',
    'UQ (Code) WHERE Code IS NOT NULL',
    'IX (Ref)',
    'IX (Code)',
  ];

  it('Mermaid: kommentarlinjer som Mermaid ignorerer, og som læses igen', () => {
    const text = toMermaidEr(doc);
    expect(text).toContain('%% unique index IX_Orders_CustomerId_Ref (CustomerId, Ref)');
    expect(text).toContain('%% unique index (Code) where Code IS NOT NULL');
    const back = fromMermaidEr(text);
    expect(back.warnings).toEqual([]);
    expect(indexes(back.document)).toEqual(expected);
  });

  it('PlantUML: tekstlinjer efter en ..-linje, som læses igen', () => {
    const text = toPlantUmlEr(doc);
    expect(text).toContain('  ..\n  unique index IX_Orders_CustomerId_Ref (CustomerId, Ref)');
    const back = fromPlantUmlEr(text);
    expect(back.warnings).toEqual([]);
    expect(indexes(back.document)).toEqual(expected);
  });

  it('indekslinjer genkendes, og alt andet er ikke et indeks', () => {
    expect(parseIndexLine('%% index (A)')).toMatchObject({ unique: false, columns: ['A'] });
    expect(parseIndexLine('index : int')).toBeNull();
    expect(parseIndexLine('unique index ix (a, b) where a > 1')).toEqual({
      name: 'ix',
      columns: ['a', 'b'],
      unique: true,
      filter: 'a > 1',
    });
  });
});
