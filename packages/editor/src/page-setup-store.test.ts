// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PAGE_SETUP } from '@schemawerk/core';
import { loadPageSetup, PAGE_SETUP_KEY, storePageSetup } from './page-setup-store';

describe('sideopsætningen i lageret', () => {
  beforeEach(() => localStorage.clear());

  it('huskes mellem gange', () => {
    storePageSetup({ ...DEFAULT_PAGE_SETUP, paper: 'a3', footer: ['page'] });
    expect(loadPageSetup()).toMatchObject({ paper: 'a3', footer: ['page'] });
  });

  it('giver standarden, når intet eller noget ødelagt er gemt', () => {
    expect(loadPageSetup()).toEqual(DEFAULT_PAGE_SETUP);
    localStorage.setItem(PAGE_SETUP_KEY, '{');
    expect(loadPageSetup()).toEqual(DEFAULT_PAGE_SETUP);
  });
});
