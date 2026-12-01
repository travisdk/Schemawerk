// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import {
  fromFreeMind,
  fromMermaidMindmap,
  fromOpml,
  fromPlantUmlMindmap,
  fromXmind,
} from './index';

const warnings = (r: { warnings: readonly string[] }) => r.warnings.join(' ');

describe('billeder tælles som billeder (ikke som hooks)', () => {
  it('FreeMind: ExternalObject-hook på noden er et billede', () => {
    const r = fromFreeMind(
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="Images/x.png" SIZE="0.4" NAME="ExternalObject"/></node></map>',
    );
    expect(warnings(r)).toBe('Left out 1 thing(s) that the mind map cannot show: 1 image(s).');
  });

  it('FreeMind: <img> i richcontent er et billede, også når det ligger i en note', () => {
    const r = fromFreeMind(
      '<map version="freeplane 1.12.1"><node TEXT="A"><richcontent TYPE="NODE"><html><body><p>Tekst</p><img src="a.png"/></body></html></richcontent></node></map>',
    );
    expect(r.document.nodes[1]?.text ?? r.document.nodes[0]?.text).toBe('A');
    expect(warnings(r)).toBe('Left out 1 thing(s) that the mind map cannot show: 1 image(s).');
  });

  it('andre hooks (fx formler) tælles stadig som hook', () => {
    const r = fromFreeMind(
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook NAME="plugins/latex/LatexNodeHook.properties" EQUATION="x"/></node></map>',
    );
    expect(warnings(r)).toBe('Left out 1 thing(s) that the mind map cannot show: 1 hook(s).');
  });

  it('PlantUML: <img:sti> i en node tælles som billede og fjernes fra teksten', () => {
    const r = fromPlantUmlMindmap(
      '@startmindmap\n* Rod\n** Med billede <img:pic.png>\n@endmindmap',
    );
    expect(r.document.nodes.map((n) => n.text)).toEqual(['Rod', 'Med billede']);
    expect(warnings(r)).toBe('Left out 1 thing(s) that the mind map cannot show: 1 image(s).');
  });

  it('XMind: et billede på et emne (nyt format) og xhtml:img (XMind 8) tælles', () => {
    const json = JSON.stringify([
      {
        title: 'S',
        rootTopic: {
          title: 'R',
          image: { src: 'xap:resources/a.png' },
          children: { attached: [{ title: 'B' }] },
        },
      },
    ]);
    const r = fromXmind(zipSync({ 'content.json': strToU8(json) }));
    expect(warnings(r)).toBe('Left out 1 thing(s) that the mind map cannot show: 1 image(s).');
    const xml =
      '<?xml version="1.0"?><xmap-content><sheet><topic><title>R</title><children><topics type="attached"><topic><title>B</title><xhtml:img src="xap:x.png"/></topic></topics></children></topic></sheet></xmap-content>';
    const r2 = fromXmind(zipSync({ 'content.xml': strToU8(xml) }));
    expect(warnings(r2)).toBe('Left out 1 thing(s) that the mind map cannot show: 1 image(s).');
  });
});

describe('ting der ikke vises tælles (ingen stille tab)', () => {
  it('FreeMind: et LINK-attribut på en node er et link', () => {
    const r = fromFreeMind(
      '<map version="freeplane 1.12.1"><node TEXT="A" LINK="https://example.invalid/"/></map>',
    );
    expect(warnings(r)).toBe('Left out 1 thing(s) that the mind map cannot show: 1 link(s).');
  });

  it('Mermaid: ::-direktiver som ikke er ikoner er ikke noder, og springes over', () => {
    const r = fromMermaidMindmap('mindmap\n  root\n    A\n    ::style(x)');
    expect(r.document.nodes.map((n) => n.text)).toEqual(['root', 'A']);
    expect(warnings(r)).toBe(
      'Left out 1 thing(s) that the mind map cannot show: 1 other element(s).',
    );
  });

  it('OPML: description tælles som note', () => {
    const r = fromOpml(
      '<opml version="2.0"><head><title>T</title></head><body><outline text="A" description="Lang tekst"/></body></opml>',
    );
    expect(warnings(r)).toBe('Left out 1 thing(s) that the mind map cannot show: 1 note(s).');
  });
});

describe('XMind 8: relationer og rammer tælles pr. element', () => {
  it('to relationer og en ramme giver tre udeladte ting', () => {
    const xml =
      '<?xml version="1.0"?><xmap-content><sheet><topic><title>R</title></topic><relationships><relationship id="a"/><relationship id="b"/></relationships><boundaries><boundary id="c"/></boundaries></sheet></xmap-content>';
    const r = fromXmind(zipSync({ 'content.xml': strToU8(xml) }));
    expect(warnings(r)).toBe(
      'Left out 3 thing(s) that the mind map cannot show: 2 relation(s), 1 boundary(ies).',
    );
  });
});
