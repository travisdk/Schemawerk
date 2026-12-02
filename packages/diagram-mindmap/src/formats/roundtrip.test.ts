// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exampleDocument, type DiagramDocument, setLocale } from '@schemawerk/core';
import { mindMapExamples } from '../examples';
import {
  fromFreeMind,
  fromMermaidMindmap,
  fromOpml,
  fromPlantUmlMindmap,
  toFreeMind,
  toMermaidMindmap,
  toOpml,
  toPlantUmlMindmap,
} from './index';
import { specOf, type TopicSpec } from './spec';
import { markerNameIn, type IconFormat } from './icon-table';

const fixture = (name: string) => readFileSync(join(__dirname, '../../fixtures', name), 'utf8');

/** Det der skal bevares: tekst, struktur, side for hovedgrene, foldning og farve (titlen er ikke en del af det). */
const shape = (doc: DiagramDocument): TopicSpec => specOf(doc).root;

/** Formaterne der går tur uden tab; hvert har en eksport og en import. */
const FORMATS = [
  {
    id: 'freemind',
    icons: 'freemind' as IconFormat,
    keepsNotes: true,
    exporter: toFreeMind,
    importer: (text: string) => fromFreeMind(text),
  },
  {
    id: 'opml',
    icons: 'markdown' as IconFormat,
    keepsNotes: false,
    exporter: toOpml,
    importer: (text: string) => fromOpml(text),
  },
  {
    id: 'mermaid-mindmap',
    icons: 'mermaid' as IconFormat,
    keepsNotes: false,
    exporter: toMermaidMindmap,
    importer: (text: string) => fromMermaidMindmap(text),
  },
  {
    id: 'plantuml-mindmap',
    icons: 'plantuml' as IconFormat,
    keepsNotes: false,
    exporter: toPlantUmlMindmap,
    importer: (text: string) => fromPlantUmlMindmap(text),
  },
] as const;

/** Uden noter: de formater der ikke kan gemme dem, sammenlignes uden dem (de nævnes i en advarsel). */
const withoutNotes = (t: TopicSpec): TopicSpec => ({
  ...t,
  note: null,
  children: t.children.map(withoutNotes),
});

/** Kun de markører formatet kender: andre (fx stjerner i FreeMind) nævnes i en advarsel ved eksport. */
/** Det formatet kan skrive af ikoner: markører med navn, og emoji-ikoner kun i tekstformaterne. */
const onlyExpressible = (t: TopicSpec, icons: IconFormat): TopicSpec => ({
  ...t,
  icons: (t.icons ?? []).filter((r) => icons === 'markdown' && r.startsWith('emoji:')),
  markers: (t.markers ?? []).filter((m) => markerNameIn(icons, m) !== null),
  children: t.children.map((c) => onlyExpressible(c, icons)),
});

describe('frem-og-tilbage: mind map-formaterne', () => {
  for (const [source, name] of [
    [() => fromFreeMind(fixture('freeplane-trip.mm')), 'FreeMind'],
    [() => fromOpml(fixture('opml-tool.opml')), 'OPML'],
    [() => fromMermaidMindmap(fixture('mermaid-shapes.mmd')), 'Mermaid'],
    [() => fromPlantUmlMindmap(fixture('plantuml-sides.puml')), 'PlantUML'],
  ] as const) {
    for (const format of FORMATS) {
      it(`${name}-fil → ${format.id} → ${format.id} bevarer struktur, tekst, side, foldning og farve`, () => {
        const doc = source().document;
        const exported = format.exporter(doc);
        const back = format.importer(exported).document;
        const expected = onlyExpressible(shape(doc), format.icons);
        expect(shape(back)).toEqual(format.keepsNotes ? expected : withoutNotes(expected));
      });
    }
  }
});

describe('frem-og-tilbage: indbyggede mind map-eksempler', () => {
  for (const example of mindMapExamples) {
    for (const locale of ['en', 'da']) {
      it(`${example.id} (${locale}) kan eksporteres til alle formater og importeres igen uden tab`, () => {
        setLocale(locale);
        try {
          const doc = exampleDocument(example, locale, '2026-01-01T00:00:00.000Z');
          for (const format of FORMATS) {
            const back = format.importer(format.exporter(doc));
            expect(back.warnings, format.id).toEqual([]);
            expect(shape(back.document), format.id).toEqual(
              onlyExpressible(shape(doc), format.icons),
            );
          }
        } finally {
          setLocale('en');
        }
      });
    }
  }
});
