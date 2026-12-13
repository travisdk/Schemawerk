// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ICON_FULL,
  ICON_SIMPLE,
  ICON_SMALL,
  LOGO_WIDTH,
  WORDMARK_SCHEMA,
  WORDMARK_WERK,
} from './brand-paths';

const asset = (name: string) =>
  readFileSync(new URL(`../../../assets/brand/${name}.svg`, import.meta.url), 'utf8');

describe('logoet i appen', () => {
  it('er det samme som kilderne i assets/brand (kør scripts/brand-icons.mjs)', () => {
    expect(asset('icon')).toContain(ICON_FULL);
    expect(asset('icon-simple')).toContain(ICON_SIMPLE);
    expect(asset('icon-small')).toContain(ICON_SMALL);
    for (const logo of [asset('logo-light'), asset('logo-dark')]) {
      expect(logo).toContain(`viewBox="0 0 ${LOGO_WIDTH} 100"`);
      expect(logo).toContain(WORDMARK_SCHEMA);
      expect(logo).toContain(WORDMARK_WERK);
    }
  });
});
