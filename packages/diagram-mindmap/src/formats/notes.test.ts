// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { fromFreeMind, toFreeMind } from './freemind';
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
