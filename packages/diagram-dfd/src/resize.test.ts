// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { measureElement } from './measure';
import { EXTERNAL_NODE, PROCESS_NODE } from './constants';

const TEXT = 'Godkend den samlede bestilling';

describe('valgt størrelse', () => {
  it('ombryder teksten, men knækker ikke ord og bliver aldrig mindre end teksten', () => {
    const natural = measureElement(EXTERNAL_NODE, TEXT, 'yourdon');
    const narrow = measureElement(EXTERNAL_NODE, TEXT, 'yourdon', undefined, {
      width: 1,
      height: 1,
    });
    expect(narrow.width).toBeLessThanOrEqual(natural.width);
    expect(narrow.lines.join(' ')).toBe(TEXT);
    expect(narrow.height).toBeGreaterThanOrEqual(narrow.lines.length * 18);
  });

  it('holder en proces-cirkel rund', () => {
    const size = measureElement(PROCESS_NODE, TEXT, 'yourdon', undefined, {
      width: 300,
      height: 10,
    });
    expect([size.width, size.height]).toEqual([300, 300]);
  });
});
