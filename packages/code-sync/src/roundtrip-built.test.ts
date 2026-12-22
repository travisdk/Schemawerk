import type { CodeGenerator } from '@schemawerk/core';
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setLocale } from '@schemawerk/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { createCodeExportService } from './gen-service';
import { classSignature, erSignature, reimport } from './test-signatures';
import { fromSql } from '@schemawerk/diagram-er';
import { sampleClasses } from './test-sample';

// Advarslerne oversættes; her læses de på dansk.
beforeAll(() => setLocale('da'));

function fileText(files: readonly { path: string; text: string }[], path: string): string {
  const f = files.find((x) => x.path === path);
  if (!f) throw new Error(`mangler ${path}`);
  return f.text;
}

const exporter = createCodeExportService();
const gen = (type: string, id: string): CodeGenerator => {
  const g = exporter.generatorsFor(type).find((x) => x.id === id);
  if (!g) throw new Error(`mangler ${id}`);
  return g;
};

describe('round trip: bygget klassediagram', () => {
  for (const [language, id, options, ignoreNamespace, ts] of [
    ['csharp', 'csharp-classes', { namespace: '', pascalMembers: false }, false, false],
    [
      'typescript',
      'typescript-classes',
      { layout: 'per-type', enums: 'enum', module: 'model' },
      true,
      true,
    ],
    [
      'typescript',
      'typescript-classes',
      { layout: 'single', enums: 'enum', module: 'model' },
      true,
      true,
    ],
  ] as const) {
    it(`${id} (${JSON.stringify(options)}) giver det samme diagram igen`, async () => {
      const doc = sampleClasses(ts);
      const result = gen('uml-class', id).generate(doc, options);
      expect(result.warnings.filter((w) => !w.includes('navnerum'))).toEqual([]);
      const back = await reimport(result.files, language, 'class');
      expect(classSignature(back.document, { ignoreNamespace })).toEqual(
        classSignature(doc, { ignoreNamespace }),
      );
    });
  }

  it('C#-filerne har navnerum, using-linjer for andre navnerum, og en krop der kaster', () => {
    const { files } = gen('uml-class', 'csharp-classes').generate(sampleClasses(), {
      namespace: '',
    });
    const circle = fileText(files, 'Circle.cs');
    expect(circle).toContain('namespace Geo;');
    expect(circle).toContain('public class Circle : Shape');
    expect(circle).toContain('throw new NotImplementedException();');
    const shape = fileText(files, 'Shape.cs');
    expect(shape).toContain('public abstract double Area();');
    expect(shape).toContain('public abstract class Shape');
  });

  it('en forbindelse der ikke kan udtrykkes i kode, får en advarsel', () => {
    const doc = sampleClasses();
    const withDependency = {
      ...doc,
      edges: [
        ...doc.edges,
        { id: 'x', type: 'uml.dependency', source: 'b', target: 'd', data: {} },
      ],
    };
    const { warnings } = gen('uml-class', 'csharp-classes').generate(withDependency, {
      namespace: '',
    });
    expect(warnings.some((w) => w.includes('uml.dependency'))).toBe(true);
  });
});

const SQL = `
CREATE TABLE customers (id INT PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, credit DECIMAL(10,2) NULL);
CREATE TABLE profiles (id INT PRIMARY KEY, customer_id INT NOT NULL UNIQUE REFERENCES customers(id), bio TEXT);
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id INT NOT NULL REFERENCES customers(id), total NUMERIC(12,2) NOT NULL, placed TIMESTAMP NOT NULL, note VARCHAR(40));
CREATE TABLE order_lines (order_id BIGINT NOT NULL REFERENCES orders(id), line_no INT NOT NULL, qty SMALLINT NOT NULL, PRIMARY KEY (order_id, line_no));
`;

describe('round trip: EF Core fra SQL', () => {
  it('ER-diagram med 1:1, valgfri relation, unik kolonne, decimaltype og sammensat nøgle', async () => {
    const doc = fromSql(SQL).document;
    const { files, warnings } = gen('er', 'csharp-efcore').generate(doc, { namespace: 'Shop' });
    expect(warnings).toEqual([]);
    const back = await reimport(files, 'csharp', 'er');
    expect(erSignature(back.document)).toEqual(erSignature(doc));
  });

  it('en kommentar og en ikke-numerisk standardværdi giver en advarsel', () => {
    const doc = fromSql(
      `CREATE TABLE t (id INT PRIMARY KEY, note VARCHAR(10) DEFAULT 'ny');`,
    ).document;
    const { warnings } = gen('er', 'csharp-efcore').generate(doc, { namespace: '' });
    expect(warnings.some((w) => w.includes('standardværdien'))).toBe(true);
  });
});
