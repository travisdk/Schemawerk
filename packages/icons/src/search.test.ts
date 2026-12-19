// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { searchIcons } from './search';
import { assertAllowed, iconId, ICON_SETS, LUCIDE_SET, parseIconId } from './sets';

const NAMES = [
  'database',
  'cloud',
  'cloud-upload',
  'server',
  'user',
  'users',
  'smartphone',
  'credit-card',
  'wallet',
  'warehouse',
  'package',
  'mail',
];

describe('ikonsøgning', () => {
  it.each([
    ['database', 'database'],
    ['sky', 'cloud'],
    ['bruger', 'user'],
    ['server', 'server'],
    ['mobil', 'smartphone'],
    ['betaling', 'credit-card'],
    ['lager', 'database'],
  ])('finder «%s»', (query, expected) => {
    expect(searchIcons(NAMES, query, 'all')).toContain(expected);
  });

  it('sætter det bedste match først og kræver alle ord', () => {
    expect(searchIcons(NAMES, 'cloud', 'all')[0]).toBe('cloud');
    expect(searchIcons(NAMES, 'sky upload', 'all')).toEqual(['cloud-upload']);
    expect(searchIcons(NAMES, 'findesikke', 'all')).toEqual([]);
  });

  it('holder rækkefølgen uden søgetekst og filtrerer på kategori', () => {
    expect(searchIcons(NAMES, '', 'all')).toEqual(NAMES);
    expect(searchIcons(NAMES, '', 'people')).toEqual(['user', 'users']);
  });
});

describe('ikonsæt', () => {
  it('har en tilladt licens på hvert sæt', () => {
    for (const set of ICON_SETS) expect(() => assertAllowed(set)).not.toThrow();
  });

  it('afviser GPL', () => {
    expect(() => assertAllowed({ id: 'x', license: 'GPL-3.0' })).toThrow();
  });

  it('læser id’er, også fra ukendte sæt, og afviser vrøvl', () => {
    expect(parseIconId(iconId(LUCIDE_SET, 'database'))).toEqual({
      set: 'lucide',
      name: 'database',
    });
    expect(parseIconId('tabler:cloud')).toEqual({ set: 'tabler', name: 'cloud' });
    expect(parseIconId('<svg>')).toBeNull();
    expect(parseIconId(5)).toBeNull();
  });
});
