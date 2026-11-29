// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { fromMarkdownOutline, parseOutline, toMarkdownOutline, toOutline } from './markdown';
import { validateMindMap } from './validate';
import { docFromOutline, o, randomOutline, rng } from './test-utils';

describe('Markdown-eksport', () => {
  it('skriver roden som overskrift og resten som indrykket liste', () => {
    const doc = docFromOutline(o('Projekt', o('Mål', o('Kort sigt'), o('Lang sigt')), o('Team')));
    expect(toMarkdownOutline(doc)).toBe('# Projekt\n- Mål\n  - Kort sigt\n  - Lang sigt\n- Team\n');
  });
});

describe('Markdown-import', () => {
  it('læser punktlister med mellemrum eller tabulatorer', () => {
    expect(parseOutline('- A\n  - A1\n    - A1a\n- B')).toEqual([
      o('A', o('A1', o('A1a'))),
      o('B'),
    ]);
    expect(parseOutline('* A\n\t* A1\n+ B')).toEqual([o('A', o('A1')), o('B')]);
  });

  it('læser nummererede lister og ujævn indrykning', () => {
    expect(parseOutline('1. A\n   2) A1\n      - A1a\n 3. B')).toEqual([
      o('A', o('A1', o('A1a'))),
      o('B'),
    ]);
  });

  it('lader overskrifter danne niveauer og lister høre under seneste overskrift', () => {
    const md = '# Rod\n\n## Første\n- punkt\n  - under\n## Anden\n### Dybere\n- x';
    expect(parseOutline(md)).toEqual([
      o('Rod', o('Første', o('punkt', o('under'))), o('Anden', o('Dybere', o('x')))),
    ]);
  });

  it('accepterer indrykkede linjer uden punkttegn og ignorerer tomme linjer', () => {
    expect(parseOutline('Rod\n  A\n    A1\n\n  B\r\n')).toEqual([
      o('Rod', o('A', o('A1')), o('B')),
    ]);
  });

  it('samler flere topniveauer under en ny rod', () => {
    const doc = fromMarkdownOutline('- A\n- B', { fallbackTitle: 'Import' });
    expect(toOutline(doc)).toEqual(o('Import', o('A'), o('B')));
    expect(validateMindMap(doc)).toEqual([]);
  });

  it('giver et gyldigt mind map med én rod for tom tekst', () => {
    const doc = fromMarkdownOutline('');
    expect(validateMindMap(doc)).toEqual([]);
    expect(toOutline(doc).children).toEqual([]);
  });
});

describe('Markdown frem og tilbage uden tab', () => {
  it('bevarer struktur og tekst for faste eksempler', () => {
    const original = docFromOutline(
      o(
        'Rod # med hash',
        o('- starter med streg', o('1. ligner nummer')),
        o('C#'),
        o(''),
        o('Æ Ø Å <&>'),
      ),
    );
    const restored = fromMarkdownOutline(toMarkdownOutline(original));
    expect(toOutline(restored)).toEqual(toOutline(original));
  });

  it('bevarer struktur og tekst for 100 tilfældige træer', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const original = docFromOutline(randomOutline(rng(seed), 5, 5));
      const markdown = toMarkdownOutline(original);
      const restored = fromMarkdownOutline(markdown);
      expect(toOutline(restored)).toEqual(toOutline(original));
      expect(toMarkdownOutline(restored)).toBe(markdown);
    }
  });
});
