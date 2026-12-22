// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { lucideRef, emojiRef } from '@schemawerk/core';
import { fromFreeMind, toFreeMind } from './freemind';
import { fromMermaidMindmap, toMermaidMindmap } from './mermaid-mindmap';
import { fromPlantUmlMindmap, toPlantUmlMindmap } from './plantuml-mindmap';
import { fromMarkdownOutline, toMarkdownOutline } from '../markdown';
import { fromOpml, toOpml } from './opml';
import { specOf, specToDocument, type TopicSpec } from './spec';
import { iconsPerNode, markerNameIn, type IconFormat } from './icon-table';

const SAMPLE: TopicSpec = {
  text: 'Projekt',
  side: null,
  collapsed: false,
  color: null,
  image: null,
  note: null,
  icons: [],
  markers: [],
  children: [
    {
      text: 'Brug',
      side: 'right',
      collapsed: false,
      color: null,
      image: null,
      note: null,
      icons: [lucideRef('star'), emojiRef('🍕')],
      markers: ['priority:1', 'flag:red', 'progress:50', 'face:angry', 'status:warning'],
      children: [
        {
          text: 'Ikke vigtig',
          side: null,
          collapsed: false,
          color: null,
          image: null,
          note: null,
          icons: [],
          markers: ['star:yellow', 'status:question'],
          children: [],
        },
      ],
    },
  ],
};

/**
 * Det formatet kan skrive: markører med navn (højst iconsPerNode pr. element), og emoji-ikoner hvis formatet
 * kan vise emojis (Lucide-ikoner og andre emojis udelades).
 */
function expressibleOnly(topic: TopicSpec, format: IconFormat): TopicSpec {
  const emojiOk = format === 'markdown';
  return {
    ...topic,
    icons: (topic.icons ?? []).filter((r) => emojiOk && r.startsWith('emoji:')),
    markers: (topic.markers ?? [])
      .filter((m) => markerNameIn(format, m) !== null)
      .slice(0, iconsPerNode(format)),
    children: topic.children.map((c) => expressibleOnly(c, format)),
  };
}

const withoutNote = (topic: TopicSpec): TopicSpec => ({
  ...topic,
  note: null,
  children: topic.children.map(withoutNote),
});

const doc = specToDocument({ title: 'Projekt', root: SAMPLE });
const markersOf = (d: ReturnType<typeof specToDocument>) => specOf(d).root;

describe('markører og ikoner frem og tilbage', () => {
  const cases: [
    string,
    IconFormat,
    () => string,
    (text: string) => ReturnType<typeof specToDocument>,
  ][] = [
    ['FreeMind', 'freemind', () => toFreeMind(doc), (t) => fromFreeMind(t).document],
    ['Markdown', 'markdown', () => toMarkdownOutline(doc), (t) => fromMarkdownOutline(t)],
    ['OPML', 'markdown', () => toOpml(doc), (t) => fromOpml(t).document],
    ['Mermaid', 'mermaid', () => toMermaidMindmap(doc), (t) => fromMermaidMindmap(t).document],
    ['PlantUML', 'plantuml', () => toPlantUmlMindmap(doc), (t) => fromPlantUmlMindmap(t).document],
  ];
  for (const [name, format, exportText, importDoc] of cases) {
    it(`${name} bevarer de markører formatet kan skrive, og udelader resten`, () => {
      const back = markersOf(importDoc(exportText()));
      expect(stripNotes(back)).toEqual(stripNotes(expressibleOnly(SAMPLE, format)));
    });
  }
});

/** Tekst og markører sammenlignes; formaterne uden noter og billeder ser dem ikke. */
function stripNotes(t: TopicSpec): TopicSpec {
  return withoutNote({
    ...t,
    image: null,
    collapsed: false,
    color: null,
    side: null,
  }) as TopicSpec;
}

describe('ikonlæsning', () => {
  it('Freeplane-ikoner bliver markører, og ukendte navne springes over med advarsel', () => {
    const text = `<map version="freeplane 1.12.1"><node TEXT="Rod"><node TEXT="Opgave"><icon BUILTIN="full-2"/><icon BUILTIN="unknown-icon"/></node></node></map>`;
    const result = fromFreeMind(text);
    const child = specOf(result.document).root.children[0];
    expect(child?.markers).toEqual(['priority:2']);
    expect(result.warnings.join(' ')).toContain('1 icon(s)');
  });

  it('PlantUML-ikoner <&navn> bliver markører og fjernes fra teksten', () => {
    const text = `@startmindmap\n* Rod\n** <&check> Færdig\n@endmindmap\n`;
    const child = specOf(fromPlantUmlMindmap(text).document).root.children[0];
    expect(child?.text).toBe('Færdig');
    expect(child?.markers).toEqual(['status:yes']);
  });

  it('Mermaid ::icon(fa …) bliver markør på noden lige før', () => {
    const text = `mindmap\n  Rod\n    Opgave\n      ::icon(fa fa-check)\n`;
    const child = specOf(fromMermaidMindmap(text).document).root.children[0];
    expect(child?.markers).toEqual(['status:yes']);
  });

  it('Markdown-emojis i starten af en punkt bliver markører', () => {
    const text = `# Rod\n- ✅ Gjort\n- 🍕 Frokost\n`;
    const root = specOf(fromMarkdownOutline(text)).root;
    expect(root.children[0]?.text).toBe('Gjort');
    expect(root.children[0]?.markers).toEqual(['status:yes']);
    expect(root.children[1]?.icons).toEqual(['emoji:🍕']);
  });
});
