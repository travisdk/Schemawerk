// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE_SETUP, normalizePageSetup } from './page-setup';

describe('normalizePageSetup', () => {
  it('giver standarden for tomme og forkerte værdier', () => {
    for (const value of [undefined, null, 7, 'a4', {}])
      expect(normalizePageSetup(value)).toEqual(DEFAULT_PAGE_SETUP);
  });

  it('bevarer gyldige værdier', () => {
    const setup = {
      ...DEFAULT_PAGE_SETUP,
      paper: 'custom',
      customWidth: 100,
      customHeight: 150,
      orientation: 'landscape',
      margins: { top: 1, right: 2, bottom: 3, left: 4 },
      scaling: 'percent',
      percent: 75,
      header: ['name'],
      footer: ['date', 'page'],
      keepTheme: true,
      selectionOnly: true,
    } as const;
    expect(normalizePageSetup(JSON.parse(JSON.stringify(setup)))).toEqual(setup);
  });

  it('klemmer tal ind i grænserne og fjerner ukendte felter', () => {
    const result = normalizePageSetup({
      customWidth: 1,
      percent: 1e9,
      margins: { top: -5, left: Number.NaN },
      footer: ['page', 'x', 'page'],
    });
    expect(result.customWidth).toBe(50);
    expect(result.percent).toBe(1000);
    expect(result.margins).toEqual({ top: 0, right: 10, bottom: 10, left: 10 });
    expect(result.footer).toEqual(['page']);
  });
});
