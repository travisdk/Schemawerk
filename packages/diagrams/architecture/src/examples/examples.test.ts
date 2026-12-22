// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { serializeDocument } from '@schemawerk/core';
import { buildArchitectureExample } from './build';
import { ARCHITECTURE_EXAMPLES } from './sources';

/**
 * Eksemplernes .swerk-indhold genereres fra kilderne. Ændres en kilde eller arrangeringen,
 * opdateres filerne med `pnpm vitest run packages/diagrams/architecture/src/examples -u`.
 */
describe('Arkitektureksempler', () => {
  for (const example of ARCHITECTURE_EXAMPLES)
    for (const locale of ['en', 'da'])
      it(`${example.id} (${locale}) er genereret fra kilden`, async () => {
        const doc = buildArchitectureExample(example, locale);
        await expect(serializeDocument(doc)).toMatchFileSnapshot(`./${example.id}.${locale}.json`);
      });
});
