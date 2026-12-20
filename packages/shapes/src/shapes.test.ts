// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { estimateTextWidth } from '@schemawerk/core';
import { fitShape, shapeParts, shapeSvg, shapeTextArea, SHAPE_IDS, wrapWords } from './index';
import type { ShapeId } from './geometry';

const FONT = { size: 14, weight: 400 };
const W = 120;
const H = 60;

describe('figurerne', () => {
  it('har ISO-figurerne og basisfigurerne', () => {
    for (const id of [
      'terminator',
      'process',
      'decision',
      'io',
      'predefined-process',
      'document',
      'multi-document',
      'manual-input',
      'manual-operation',
      'preparation',
      'data-store',
      'database',
      'connector',
      'off-page-connector',
      'delay',
      'annotation',
      'rectangle',
      'rounded-rectangle',
      'ellipse',
      'triangle',
      'star',
      'arrow',
      'line',
    ] as const) {
      expect(SHAPE_IDS).toContain(id);
    }
    expect(SHAPE_IDS).toContain('text');
  });

  it.each(SHAPE_IDS.filter((id) => id !== 'text'))('%s giver stier med endelige tal', (id) => {
    const parts = shapeParts(id, W, H);
    expect(parts.length).toBeGreaterThan(0);
    for (const part of parts) {
      expect(part.d).toMatch(/^M/);
      expect(part.d).not.toMatch(/NaN|Infinity/);
    }
  });

  it('en tekstboks har ingen dele', () => {
    expect(shapeParts('text', W, H)).toEqual([]);
  });

  it.each(SHAPE_IDS)('%s har et tekstfelt inden for figuren', (id) => {
    const area = shapeTextArea(id as ShapeId, W, H);
    expect(area.x).toBeGreaterThanOrEqual(0);
    expect(area.y).toBeGreaterThanOrEqual(0);
    expect(area.x + area.width).toBeLessThanOrEqual(W + 1e-9);
    expect(area.y + area.height).toBeLessThanOrEqual(H + 1e-9);
  });

  it('tekst i en rombe holder sig inden for rombens omrids', () => {
    const area = shapeTextArea('decision', W, H);
    const cx = W / 2;
    const cy = H / 2;
    for (const [x, y] of [
      [area.x, area.y],
      [area.x + area.width, area.y],
      [area.x, area.y + area.height],
      [area.x + area.width, area.y + area.height],
    ] as const) {
      expect(Math.abs(x - cx) / (W / 2) + Math.abs(y - cy) / (H / 2)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});

describe('ombrydning', () => {
  it('deler aldrig et ord, og holder linjerne under bredden', () => {
    const text = 'Dette er en lang tekst med ordet Supercalifragilisticexpialidocious i midten';
    const lines = wrapWords(text, 90, FONT, estimateTextWidth);
    expect(lines.join(' ')).toBe(text);
    for (const line of lines) {
      const words = line.split(' ');
      if (words.length > 1) expect(estimateTextWidth(line, FONT)).toBeLessThanOrEqual(90);
    }
  });

  it('et ord der er bredere end linjen står alene på sin linje', () => {
    const lines = wrapWords('kort Supercalifragilisticexpialidocious', 40, FONT, estimateTextWidth);
    expect(lines).toEqual(['kort', 'Supercalifragilisticexpialidocious']);
  });

  it('bevarer linjeskift i teksten', () => {
    expect(wrapWords('en\ntwo', 500, FONT, estimateTextWidth)).toEqual(['en', 'two']);
  });

  it('en figur vokser, så et langt ord får plads', () => {
    const fitted = fitShape('process', 'Supercalifragilisticexpialidocious', {
      font: FONT,
      lineHeight: 18,
      minWidth: 60,
      minHeight: 40,
      padding: 10,
      maxTextWidth: 170,
    });
    expect(fitted.width).toBeGreaterThanOrEqual(
      estimateTextWidth('Supercalifragilisticexpialidocious', FONT),
    );
    expect(fitted.lines).toEqual(['Supercalifragilisticexpialidocious']);
  });

  it('en rombe bliver større end en rektangel til samme tekst', () => {
    const options = {
      font: FONT,
      lineHeight: 18,
      minWidth: 60,
      minHeight: 40,
      padding: 10,
      maxTextWidth: 170,
    };
    const text = 'Er betalingen godkendt?';
    const rect = fitShape('process', text, options);
    const diamond = fitShape('decision', text, options);
    expect(diamond.width).toBeGreaterThan(rect.width);
    expect(diamond.height).toBeGreaterThan(rect.height);
  });
});

describe('SVG-markup', () => {
  it('skriver stier med fyld og streg, og stiplet når det er valgt', () => {
    const svg = shapeSvg('predefined-process', W, H, {
      fill: '#fff',
      stroke: '#000',
      strokeWidth: 1.5,
      dash: '4 3',
    });
    expect(svg).toContain('fill="#fff"');
    expect(svg).toContain('fill="none"');
    expect(svg).toContain('stroke-dasharray="4 3"');
  });
});
