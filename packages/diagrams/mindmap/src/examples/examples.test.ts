// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { buildExampleDocument, localized, serializeDocument, setLocale } from '@schemawerk/core';
import { createMindMapType } from '../type';
import { SOURCES } from './sources';

/**
 * Eksemplernes .swerk-indhold genereres fra kilderne med typens egen
 * importør og arrangering. Ændres en kilde eller importøren, opdateres
 * filerne med `pnpm vitest run packages/diagrams/mindmap/src/examples -u`.
 */
describe('Mind map-eksempler', () => {
  for (const source of SOURCES)
    for (const locale of ['en', 'da'])
      it(`${source.id} (${locale}) er genereret fra kilden`, async () => {
        setLocale(locale);
        try {
          const doc = buildExampleDocument(
            createMindMapType({}),
            { ...source, text: localized(source.text, locale) },
            localized(source.title, locale),
          );
          await expect(serializeDocument(doc)).toMatchFileSnapshot(`./${source.id}.${locale}.json`);
        } finally {
          setLocale('en');
        }
      });

  it('projektplanen viser prioritet, fremdrift og ikoner', () => {
    const source = SOURCES.find((s) => s.id === 'project');
    if (!source) throw new Error('mangler projektplanen');
    const doc = buildExampleDocument(
      createMindMapType({}),
      { ...source, text: localized(source.text, 'en') },
      localized(source.title, 'en'),
    );
    const markers = doc.nodes.flatMap((n) => (Array.isArray(n.data.markers) ? n.data.markers : []));
    const icons = doc.nodes.flatMap((n) => (Array.isArray(n.data.icons) ? n.data.icons : []));
    expect(markers).toEqual(expect.arrayContaining(['priority:1', 'progress:50', 'status:yes']));
    expect(icons).toEqual(expect.arrayContaining(['emoji:\u{1F310}']));
  });
});
