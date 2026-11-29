// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { estimateTextWidth, wrapText } from './text';

const font = { size: 14, weight: 400 };

describe('wrapText', () => {
  it('lader korte tekster stå på én linje', () => {
    expect(wrapText('Kort tekst', 200, font)).toEqual(['Kort tekst']);
  });

  it('ombryder ved ordgrænser inden for maksbredden', () => {
    const lines = wrapText('Dette er en ret lang tekst der skal ombrydes pænt', 120, font);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(estimateTextWidth(line, font)).toBeLessThanOrEqual(120);
    expect(lines.join(' ')).toBe('Dette er en ret lang tekst der skal ombrydes pænt');
  });

  it('deler meget lange ord', () => {
    const lines = wrapText('Supercalifragilisticexpialidocious', 60, font);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe('Supercalifragilisticexpialidocious');
  });

  it('giver én tom linje for tom tekst', () => {
    expect(wrapText('   ', 100, font)).toEqual(['']);
  });
});
