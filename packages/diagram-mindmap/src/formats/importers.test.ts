// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import {
  fromFreeMind,
  fromMermaidMindmap,
  fromOpml,
  fromPlantUmlMindmap,
  fromXmind,
  specOf,
  describeSpec,
  toFreeMind,
  toMermaidMindmap,
  toOpml,
  toPlantUmlMindmap,
  xmindSheets,
} from './index';
import { createMindMapType } from '../type';

const fixture = (name: string) => readFileSync(join(__dirname, '../../fixtures', name), 'utf8');
const tree = (
  doc: Parameters<typeof describeSpec>[0] extends never ? never : Parameters<typeof specOf>[0],
) => describeSpec(specOf(doc).root).join('\n');
const warnings = (r: { warnings: readonly string[] }) => r.warnings.join('\n');

describe('FreeMind / Freeplane', () => {
  it('læser tekst, folding, side på hovedgrene, og farve fra kanten', () => {
    const r = fromFreeMind(fixture('freeplane-trip.mm'));
    expect(tree(r.document)).toContain('Travel [right] [folded] [ocean]');
    expect(tree(r.document)).toContain('Stay [left]');
    expect(tree(r.document)).toContain('Packing [left] [folded]');
    expect(r.document.metadata.title).toBe('Weekend trip');
  });

  it('springer links, ikoner, skyer, hooks og attributter over med én samlet advarsel (noter læses)', () => {
    const w = warnings(fromFreeMind(fixture('freeplane-trip.mm')));
    expect(w).toBe(
      'Left out 5 thing(s) that the mind map cannot show: 2 link(s), 1 cloud(s), 1 attribute(s), 1 hook(s).',
    );
  });

  it('bruger HTML-indholdet når TEXT mangler', () => {
    const r = fromFreeMind(
      '<map version="freeplane 1.12.1"><node><richcontent TYPE="NODE"><html><body><p>Fra HTML</p></body></html></richcontent></node></map>',
    );
    expect(r.document.nodes[0]?.text).toBe('Fra HTML');
  });

  it('flere øverste noder: første bruges, og det siges', () => {
    const r = fromFreeMind(
      '<map version="freeplane 1.12.1"><node TEXT="A"/><node TEXT="B"/></map>',
    );
    expect(r.document.nodes[0]?.text).toBe('A');
    expect(warnings(r)).toContain('more than one top-level node');
  });

  it('eksport skriver ren FreeMind-XML der kan læses igen, også med specialtegn', () => {
    const doc = fromFreeMind(
      '<map version="freeplane 1.12.1"><node TEXT="R &amp; &lt;x&gt;"><node TEXT="Say &quot;hi&quot;"/></node></map>',
    ).document;
    const xml = toFreeMind(doc);
    expect(xml).toContain('<map version="freeplane 1.12.1">');
    expect(tree(fromFreeMind(xml).document)).toBe(tree(doc));
  });

  it('ikke-XML og filer uden <map> er ulæselige: en fejl med en forståelig besked', () => {
    expect(() => fromFreeMind('Hej verden')).toThrow(
      /FreeMind-filen kan ikke læses|cannot be read/,
    );
    expect(() => fromFreeMind('<html><body/></html>')).toThrow(/cannot be read/);
  });
});

describe('OPML', () => {
  it('læser tekst, og _side, _collapsed og _color fra Schemawerk-udvidelsen', () => {
    const r = fromOpml(fixture('opml-tool.opml'));
    expect(tree(r.document)).toContain('Marked [right] [ocean]');
    expect(tree(r.document)).toContain('Team [left] [clay]');
    expect(tree(r.document)).toContain('Projekt & mål [folded]');
    expect(r.document.metadata.title).toBe('Projektidéer');
  });

  it('en OPML fra et andet program uden udvidelser: ingen sider, og noter og links springes over', () => {
    const r = fromOpml(
      '<opml version="2.0"><head><title>T</title></head><body><outline text="A"><outline text="B" _note="x" url="https://e.invalid/"/></outline></body></opml>',
    );
    expect(tree(r.document)).toBe('A\n  B [right]');
    expect(warnings(r)).toBe(
      'Left out 2 thing(s) that the mind map cannot show: 1 note(s), 1 link(s).',
    );
  });

  it('flere øverste outlines bliver til én rod med titlen fra head', () => {
    const r = fromOpml(
      '<opml version="2.0"><head><title>Samlet</title></head><body><outline text="A"/><outline text="B"/></body></opml>',
    );
    expect(r.document.nodes[0]?.text).toBe('Samlet');
    expect(r.document.nodes).toHaveLength(3);
  });

  it('eksport skriver _side, _collapsed og _color', () => {
    const xml = toOpml(fromOpml(fixture('opml-tool.opml')).document);
    expect(xml).toContain('_side="right"');
    expect(xml).toContain('_collapsed="true"');
    expect(xml).toContain('_color="ocean"');
  });
});

describe('Mermaid mindmap', () => {
  it('læser alle nodeformerne som tekst', () => {
    const r = fromMermaidMindmap(fixture('mermaid-shapes.mmd'));
    const texts = r.document.nodes.map((n) => n.text);
    for (const expected of [
      'Produkt',
      'Kunder',
      'Segmenter',
      'Privat',
      'Konkurrenter',
      'Trusler',
      'Rammer',
      'Prisniveau',
      'Anført tekst med komma, og tal',
      'Leverancer',
      'Lager',
      'Transport',
      'Marked',
    ])
      expect(texts).toContain(expected);
    expect(r.document.metadata.title).toBe('Produktplan');
  });

  it('klasser giver side, foldning og farve; ukendte klasser springes over', () => {
    const r = fromMermaidMindmap(
      'mindmap\n  root((R))\n    A:::left folded color-ocean\n    B:::right\n    C:::unknownclass',
    );
    expect(tree(r.document)).toContain('A [left] [folded] [ocean]');
    expect(tree(r.document)).toContain('B [right]');
    expect(warnings(r)).toContain('1 class(es)');
  });

  it('::icon-linjer springes over og tælles', () => {
    expect(warnings(fromMermaidMindmap('mindmap\n  root\n    ::icon(fa fa-x)\n    A'))).toBe(
      'Left out 1 thing(s) that the mind map cannot show: 1 icon(s).',
    );
  });

  it('en tekst der ikke starter med mindmap er ikke Mermaid', () => {
    expect(() => fromMermaidMindmap('@startmindmap\n* A\n@endmindmap')).toThrow(/Mermaid/);
  });

  it('eksport koder anførselstegn og #, og læses igen med samme tekst', () => {
    const doc = fromMermaidMindmap(
      'mindmap\n  root((R))\n    "Med #quot;citat#quot; og #35;hash"',
    ).document;
    const text = toMermaidMindmap(doc);
    expect(text).toContain('#quot;');
    expect(text).toContain('title: ');
    expect(fromMermaidMindmap(text).document.nodes.map((n) => n.text)).toContain(
      'Med "citat" og #hash',
    );
  });
});

describe('PlantUML mindmap', () => {
  it('markørens længde er niveauet, + og - er venstre/højre side', () => {
    const r = fromPlantUmlMindmap(fixture('plantuml-sides.puml'));
    expect(tree(r.document)).toContain('Havearbejde [right]');
    expect(tree(r.document)).toContain('Regn [left]');
    expect(tree(r.document)).toContain('Sol [right]');
    expect(tree(r.document)).toContain('Rejser [left] [folded] [ocean]');
    expect(r.document.metadata.title).toBe('Ideer til forår');
  });

  it('Markdown-varianten med #-overskrifter', () => {
    const r = fromPlantUmlMindmap(fixture('plantuml-markdown.puml'));
    expect(tree(r.document)).toBe(
      ['Køkken', '  Madplaner [right]', '    Ugemenu', '    Indkøb', '  Redskaber [left]'].join(
        '\n',
      ),
    );
  });

  it('kommentarer og skinparam: skinparam tælles, kommentarer er stille', () => {
    expect(warnings(fromPlantUmlMindmap(fixture('plantuml-sides.puml')))).toBe(
      'Left out 1 thing(s) that the mind map cannot show: 1 other element(s).',
    );
  });

  it('hoppede niveauer hænges på det nærmeste niveau over, med advarsel', () => {
    const r = fromPlantUmlMindmap('@startmindmap\n* Rod\n**** Dyb\n@endmindmap');
    expect(tree(r.document)).toBe('Rod\n  Dyb [right]');
    expect(warnings(r)).toContain('Levels were skipped at "Dyb"');
  });

  it('eksport: farve og foldning, og side som + og -', () => {
    const text = toPlantUmlMindmap(fromPlantUmlMindmap(fixture('plantuml-sides.puml')).document);
    expect(text).toContain('@startmindmap');
    expect(text).toContain('[collapsed]');
    expect(text).toMatch(/\n\+\+ Havearbejde/);
    expect(text).toMatch(/\n--- Fly/);
    expect(text).toContain('@endmindmap');
  });

  it('uden @startmindmap er det ikke PlantUML', () => {
    expect(() => fromPlantUmlMindmap('* Rod')).toThrow(/PlantUML/);
  });
});

describe('XMind', () => {
  const zen = () => zipSync({ 'content.json': strToU8(fixture('xmind/content.json')) });
  const xml8 = () => zipSync({ 'content.xml': strToU8(fixture('xmind/content-8.xml')) });

  it('nyt format: ark-titler, og det første ark importeres med folding, farve og advarsler', () => {
    expect(xmindSheets(zen())).toEqual(['Forår', 'Efterår']);
    const r = fromXmind(zen(), { sheet: 0 });
    expect(r.document.nodes[0]?.text).toBe('Havesæson');
    expect(tree(r.document)).toContain('Jord [right] [folded] [sage]');
    expect(tree(r.document)).toContain('Husk redskaber');
    expect(warnings(r)).toBe(
      [
        'Floating topic(s) were attached under the root, because a mind map cannot have loose topics: 1.',
        'Left out 4 thing(s) that the mind map cannot show: 1 relation(s), 1 boundary(ies), 1 link(s), 1 summary(ies).',
      ].join('\n'),
    );
  });

  it('et valgt ark (det andet) bliver til sin egen rod', () => {
    const r = fromXmind(zen(), { sheet: 1 });
    expect(r.document.nodes[0]?.text).toBe('Efteråret');
    expect(r.document.metadata.title).toBe('Efterår');
  });

  it('XMind 8 (content.xml) læses med ark-titel, mapper og detached', () => {
    expect(xmindSheets(xml8())).toEqual(['Gammel plan']);
    const r = fromXmind(xml8());
    expect(r.document.nodes[0]?.text).toBe('Bil');
    expect(tree(r.document)).toContain('Motor [right] [folded]');
    expect(tree(r.document)).toContain('Ekstraudstyr');
    expect(warnings(r)).toBe(
      'Floating topic(s) were attached under the root, because a mind map cannot have loose topics: 1.',
    );
  });

  it('et ark nummer der ikke findes er en forståelig fejl', () => {
    expect(() => fromXmind(zen(), { sheet: 5 })).toThrow(/sheet 6|ark nr. 6/);
  });

  it('en fil der ikke er en zip, og en zip uden indhold, giver en forståelig fejl', () => {
    expect(() => xmindSheets(strToU8('Hej'))).toThrow(/XMind/);
    expect(() => xmindSheets(zipSync({ 'andet.txt': strToU8('x') }))).toThrow(/content/);
  });

  it('XMind er binært: tekstimporten siger at filen skal vælges', () => {
    const xmind = createMindMapType({}).textImports?.find((i) => i.id === 'xmind');
    expect(xmind?.binary).toBe(true);
    expect(() => xmind?.import('tekst')).toThrow();
  });
});

describe('eksport til mind map-formater er rene strenge', () => {
  it('alle formater eksporterer uden at kaste for et tomt mind map', () => {
    const doc = fromMermaidMindmap('mindmap\n  root').document;
    for (const text of [
      toFreeMind(doc),
      toOpml(doc),
      toMermaidMindmap(doc),
      toPlantUmlMindmap(doc),
    ])
      expect(text.length).toBeGreaterThan(10);
  });
});
