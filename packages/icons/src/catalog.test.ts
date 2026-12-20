// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { KEYWORDS } from './keywords';
import { searchCatalog, type CatalogEntry } from './search';
import { iconCategoryOf } from './categories';
import { iconId, ICON_SETS, LUCIDE_SET, parseIconId, setName, TABLER_SET } from './sets';
import { TABLER_ICONS } from './gen/tabler-index';

const CATALOG: CatalogEntry[] = [
  { set: 'lucide', name: 'cloud', category: 'nature' },
  { set: 'lucide', name: 'rocket', category: 'travel' },
  { set: 'lucide', name: 'lock', category: 'tools' },
  { set: 'tabler', name: 'cloud', category: 'nature' },
  { set: 'tabler', name: 'lock', category: 'tools' },
  { set: 'tabler', name: 'lock-open', category: 'tools' },
  { set: 'tabler', name: 'shopping-cart', category: 'other' },
];

const list = (entries: readonly CatalogEntry[]) => entries.map((e) => `${e.set}:${e.name}`);

describe('ikonsæt og id’er', () => {
  it('Tabler er et tilladt sæt med eget id og licens', () => {
    expect(TABLER_SET).toMatchObject({ id: 'tabler', name: 'Tabler', license: 'MIT' });
    expect(ICON_SETS).toEqual([LUCIDE_SET, TABLER_SET]);
    expect(iconId(TABLER_SET, 'cloud')).toBe('tabler:cloud');
  });

  it('læser tabler-id’er og afviser et ukendt præfiks', () => {
    expect(parseIconId('tabler:lock-open')).toEqual({ set: 'tabler', name: 'lock-open' });
    expect(setName('tabler')).toBe('Tabler');
    expect(setName('lucide')).toBe('Lucide');
  });
});

describe('fælles søgning i begge sæt', () => {
  it('viser et navn der findes i begge sæt kun én gang (Lucide først)', () => {
    expect(list(searchCatalog(CATALOG, 'cloud', 'all', 'all'))).toEqual(['lucide:cloud']);
    expect(list(searchCatalog(CATALOG, 'lock', 'all', 'all'))).toEqual([
      'lucide:lock',
      'tabler:lock-open',
    ]);
  });

  it('filtrerer på sæt, og et valgt sæt viser sine egne ikoner også ved dubletter', () => {
    expect(list(searchCatalog(CATALOG, 'cloud', 'all', 'tabler'))).toEqual(['tabler:cloud']);
    expect(list(searchCatalog(CATALOG, 'cloud', 'all', 'lucide'))).toEqual(['lucide:cloud']);
    expect(list(searchCatalog(CATALOG, '', 'all', 'tabler'))).toEqual([
      'tabler:cloud',
      'tabler:lock',
      'tabler:lock-open',
      'tabler:shopping-cart',
    ]);
  });

  it('kategorien begrænser også det fælles resultat', () => {
    expect(list(searchCatalog(CATALOG, '', 'tools', 'all'))).toEqual([
      'lucide:lock',
      'tabler:lock-open',
    ]);
    expect(list(searchCatalog(CATALOG, '', 'travel', 'tabler'))).toEqual([]);
  });

  it('kræver alle ord i søgningen', () => {
    expect(list(searchCatalog(CATALOG, 'lock open', 'all', 'all'))).toEqual(['tabler:lock-open']);
    expect(list(searchCatalog(CATALOG, 'findesikke', 'all', 'all'))).toEqual([]);
  });
});

describe('Tabler-kategorier', () => {
  const category = (name: string) => TABLER_ICONS.find(([n]) => n === name)?.[1];

  it('oversætter Tablers kategorier til de tolv kategorier', () => {
    expect(category('cloud')).toBe('nature');
    expect(category('credit-card')).toBe('symbols');
    expect(category('database')).toBe('tools');
    expect(category('arrow-up')).toBe('arrows');
  });

  it('har alle outline-ikonerne, uden dubletter', () => {
    expect(TABLER_ICONS.length).toBeGreaterThan(5000);
    expect(new Set(TABLER_ICONS.map(([n]) => n)).size).toBe(TABLER_ICONS.length);
  });

  it('Lucide beholder sine egne kategorier', () => {
    expect(iconCategoryOf('rocket')).toBe('travel');
    expect(iconCategoryOf('user-check')).toBe('people');
  });
});

describe('danske søgeord', () => {
  it('har mindst 250 ikoner med søgeord', () => {
    expect(KEYWORDS.size).toBeGreaterThanOrEqual(250);
  });

  it.each([
    ['sky', 'cloud'],
    ['betaling', 'credit-card'],
    ['lager', 'warehouse'],
    ['lås', 'lock'],
    ['kalender', 'calendar'],
    ['pil op', 'arrow-up'],
    ['advarsel', 'triangle-alert'],
    ['nøgle', 'key'],
  ])('«%s» finder %s', (query, name) => {
    const found = searchCatalog(
      [{ set: 'tabler', name, category: 'other' }, ...CATALOG],
      query,
      'all',
      'all',
    );
    expect(found.map((e) => e.name)).toContain(name);
  });

  it('»sky« finder kun det Tabler-ikon, når det kun findes i Tabler', () => {
    const tablerOnly = [
      { set: 'tabler' as const, name: 'cloud-star', category: 'nature' as const },
    ];
    expect(list(searchCatalog(tablerOnly, 'sky', 'all', 'all'))).toEqual([]);
    expect(
      list(
        searchCatalog(
          [...tablerOnly, { set: 'tabler', name: 'cloud', category: 'nature' }],
          'sky',
          'all',
          'all',
        ),
      ),
    ).toEqual(['tabler:cloud']);
  });
});
