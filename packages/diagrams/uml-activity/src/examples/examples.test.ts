// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { buildExampleDocument, localized, serializeDocument, setLocale } from '@schemawerk/core';
import { createUmlActivityType } from '../type';
import { SOURCES } from './sources';

/**
 * Eksemplernes .swerk-indhold genereres fra kilderne med typens egen
 * importør og arrangering. Ændres en kilde eller importøren, opdateres
 * filerne med `pnpm vitest run packages/diagrams/uml-activity/src/examples -u`.
 */
describe('Aktivitetseksempler', () => {
  for (const source of SOURCES)
    for (const locale of ['en', 'da'])
      it(`${source.id} (${locale}) er genereret fra kilden`, async () => {
        setLocale(locale);
        try {
          const doc = buildExampleDocument(
            createUmlActivityType({}),
            { ...source, text: localized(source.text, locale) },
            localized(source.title, locale),
          );
          await expect(serializeDocument(doc)).toMatchFileSnapshot(`./${source.id}.${locale}.json`);
        } finally {
          setLocale('en');
        }
      });
});
