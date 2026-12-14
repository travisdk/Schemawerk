// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { displayVersion } from './version';

describe('displayVersion', () => {
  it('skriver en udgivelse uden patch-nul', () => {
    expect(displayVersion('1.0.0')).toBe('1.0');
    expect(displayVersion('2.7.0')).toBe('2.7');
  });

  it('skriver en beta med mellemrum og nummer', () => {
    expect(displayVersion('1.0.0-beta.1')).toBe('1.0 beta 1');
    expect(displayVersion('1.0.0-beta.2')).toBe('1.0 beta 2');
    expect(displayVersion('1.0.0-rc.10')).toBe('1.0 rc 10');
  });

  it('lader andre versioner stå uændrede', () => {
    expect(displayVersion('1.0.1')).toBe('1.0.1');
    expect(displayVersion('1.2.3-beta.1')).toBe('1.2.3-beta.1');
    expect(displayVersion('1.0.0-beta')).toBe('1.0.0-beta');
    expect(displayVersion('ukendt')).toBe('ukendt');
  });
});
