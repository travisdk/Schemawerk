// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { fromFreeMind, toFreeMind } from './freemind';
import { fromXmind } from './xmind';
import { toOpml } from './opml';
import { specOf } from './spec';
import { leftOutWarning } from './spec';

const NOTE_MAP =
  '<map version="freeplane 1.12.1"><node TEXT="Rod"><node TEXT="Emne"><richcontent TYPE="NOTE"><html><head></head><body><p>Første linje</p><p>Anden &amp; sidste &lt;3</p></body></html></richcontent></node></node></map>';

describe('noter (FreeMind)', () => {
  it('en note læses med ét linjeskift pr. afsnit', () => {
    const r = fromFreeMind(NOTE_MAP);
    const topic = specOf(r.document).root.children[0];
    expect(topic?.note).toBe('Første linje\nAnden & sidste <3');
    expect(r.warnings).toEqual([]);
  });

  it('noten overlever eksport og import igen, også med specialtegn', () => {
    const doc = fromFreeMind(NOTE_MAP).document;
    const exported = toFreeMind(doc);
    expect(exported).toContain('<richcontent TYPE="NOTE">');
    const back = fromFreeMind(exported).document;
    expect(specOf(back).root.children[0]?.note).toBe('Første linje\nAnden & sidste <3');
  });

  it('detaljer (DETAILS) springes stadig over med advarsel', () => {
    const r = fromFreeMind(
      '<map version="freeplane 1.12.1"><node TEXT="A"><richcontent TYPE="DETAILS"><html><body><p>x</p></body></html></richcontent></node></map>',
    );
    expect(r.warnings.join(' ')).toContain('1 note(s)');
  });
});

describe('noter i formater der ikke kan vise dem', () => {
  it('OPML nævner antallet af noter i en advarsel', () => {
    const doc = fromFreeMind(NOTE_MAP).document;
    expect(leftOutWarning(doc, 'OPML')).toEqual([
      '1 note(s) cannot be shown in OPML and were left out.',
    ]);
    expect(toOpml(doc)).not.toContain('Første linje');
  });

  it('uden noter og billeder er der ingen advarsel', () => {
    const doc = fromFreeMind('<map version="freeplane 1.12.1"><node TEXT="A"/></map>').document;
    expect(leftOutWarning(doc, 'OPML')).toEqual([]);
  });
});

describe('noter i XMind', () => {
  const zen = (topic: string) =>
    zipSync({ 'content.json': strToU8(`[{"title":"A","rootTopic":${topic}}]`) });
  const xml8 = (topic: string) =>
    zipSync({
      'content.xml': strToU8(
        `<xmap-content><sheet id="s"><title>A</title><topic id="r"><title>Rod</title>${topic}</topic></sheet></xmap-content>`,
      ),
    });

  it('ren tekst i det nye format læses som note', () => {
    const r = fromXmind(
      zen(
        '{"title":"Rod","children":{"attached":[{"title":"Emne","notes":{"plain":{"content":"Tjek pH"}}}]}}',
      ),
    );
    expect(specOf(r.document).root.children[0]?.note).toBe('Tjek pH');
    expect(r.warnings).toEqual([]);
  });

  it('XMind 8: ren tekst med linjeskift bevares', () => {
    const r = fromXmind(xml8('<notes><plain>Første linje\nAnden &amp; sidste</plain></notes>'));
    expect(specOf(r.document).root.note).toBe('Første linje\nAnden & sidste');
    expect(r.warnings).toEqual([]);
  });

  it('XMind 8: HTML-note uden ren tekst læses med ét linjeskift pr. afsnit', () => {
    const r = fromXmind(xml8('<notes><html><p>Et</p><p>To</p></html></notes>'));
    expect(specOf(r.document).root.note).toBe('Et\nTo');
  });

  it('en HTML-note i det nye format (uden ren tekst) springes over med advarsel', () => {
    const r = fromXmind(zen('{"title":"Rod","notes":{"html":{"content":"<p>x</p>"}}}'));
    expect(specOf(r.document).root.note).toBeNull();
    expect(r.warnings.join(' ')).toContain('1 note(s)');
  });
});
