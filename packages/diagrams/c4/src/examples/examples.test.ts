// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { serializeDocument } from '@schemawerk/core';
import { buildC4Example } from './build';
import { C4_EXAMPLES } from './sources';

/**
 * Eksemplernes .swerk-indhold genereres fra kilderne. Ændres en kilde, opdateres filerne med
 * `pnpm vitest run packages/diagrams/c4/src/examples -u`.
 */
describe('C4-eksempler', () => {
  for (const example of C4_EXAMPLES)
    for (const locale of ['en', 'da'])
      it(`${example.id} (${locale}) er genereret fra kilden`, async () => {
        const doc = buildC4Example(example, locale);
        await expect(serializeDocument(doc)).toMatchFileSnapshot(`./${example.id}.${locale}.json`);
      });
});
