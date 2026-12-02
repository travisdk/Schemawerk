// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { ICON_CATEGORIES, iconCategoryOf } from './icon-categories';

describe('ikonkategorier', () => {
  it('finder kategorien ud fra et af navnets dele', () => {
    expect(iconCategoryOf('rocket')).toBe('travel');
    expect(iconCategoryOf('user-check')).toBe('people');
    expect(iconCategoryOf('arrow-left')).toBe('arrows');
  });

  it('navne uden kendt del havner i "other"', () => {
    expect(iconCategoryOf('zzz-unknown-thing')).toBe('other');
  });

  it('"other" er den sidste kategori, så den altid er et valg for resten', () => {
    expect(ICON_CATEGORIES[ICON_CATEGORIES.length - 1]).toBe('other');
  });
});
