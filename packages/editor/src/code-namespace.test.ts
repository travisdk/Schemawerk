// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { suggestNamespace } from './code-namespace';

describe('forslag til C#-namespace', () => {
  it('bygges af filnavnet uden endelse', () => {
    expect(suggestNamespace('OrderSys.swerk')).toBe('OrderSys');
    expect(suggestNamespace('order-sys.swerk')).toBe('OrderSys');
  });

  it('bruger titlen, når filen ikke er gemt, og et tal får et understreg foran', () => {
    expect(suggestNamespace(null)).toBe('');
    expect(suggestNamespace('2026 plan')).toBe('_2026Plan');
  });
});
