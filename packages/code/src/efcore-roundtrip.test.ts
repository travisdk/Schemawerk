// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeGenerator, DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { MODELS } from './efcore-models';
import { createCodeExportService } from './gen-service';
import { createCodeImportService } from './service';
import { erSignature, reimport } from './test-signatures';
import { nodeWasm } from './test-utils';

/** Kode → ER-diagram → kode → ER-diagram: modellen skal være den samme, og generatoren skal ikke give advarsler. */

const importer = createCodeImportService(nodeWasm);
const generator: CodeGenerator = (() => {
  const g = createCodeExportService()
    .generatorsFor('er')
    .find((x) => x.id === 'csharp-efcore');
  if (!g) throw new Error('mangler csharp-efcore');
  return g;
})();

async function toDocument(source: string): Promise<DiagramDocument> {
  return (
    await importer.import([{ path: 'Model.cs', text: source }], {
      languages: ['csharp'],
      includePrivate: true,
      target: 'er',
    })
  ).document;
}

describe('EF Core: frem og tilbage', () => {
  it.each(Object.keys(MODELS))('%s: genereret kode giver samme model tilbage', async (name) => {
    const doc = await toDocument(MODELS[name] ?? '');
    const { files, warnings } = generator.generate(doc, { namespace: 'Shop.Data' });
    expect(warnings).toEqual([]);
    const back = await reimport(files, 'csharp', 'er');
    expect(back.warnings).toEqual([]);
    expect(erSignature(back.document)).toEqual(erSignature(doc));
  });

  it('en ER-model uden EF-kilde (flere relationer mellem samme tabeller) overlever også', async () => {
    const { fromSql } = await import('@schemawerk/diagram-er');
    const doc = fromSql(`CREATE TABLE venue (id INT PRIMARY KEY, name VARCHAR(50) NOT NULL);
      CREATE TABLE gig (id INT PRIMARY KEY, home_id INT NOT NULL REFERENCES venue(id) ON DELETE CASCADE, away_id INT REFERENCES venue(id) ON DELETE SET NULL);`).document;
    const { files, warnings } = generator.generate(doc, { namespace: '' });
    expect(warnings).toEqual([]);
    const back = await reimport(files, 'csharp', 'er');
    expect(erSignature(back.document)).toEqual(erSignature(doc));
  });
});
