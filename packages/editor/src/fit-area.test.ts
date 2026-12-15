// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { fitInto } from './fit-area';

const OPTIONS = { width: 1000, height: 600, padding: 48, step: 0.05, min: 0.2, max: 1.25 };
const BOUNDS = { x: 0, y: 0, width: 400, height: 1000 };
const HINTS = { left: 16, right: 600, inset: 100 };
const MINIMAP = { left: 800, right: 984, inset: 180 };

describe('fitInto', () => {
  it('uden overlejringer bruger hele højden', () => {
    const v = fitInto(BOUNDS, [], OPTIONS);
    expect(v.zoom).toBeCloseTo(0.5, 5);
    expect(v.y + 1000 * v.zoom).toBeLessThanOrEqual(600 - 48 + 1e-6);
  });

  it('lader det nederste ligge over en overlejring ud for diagrammet', () => {
    const v = fitInto(BOUNDS, [HINTS], OPTIONS);
    expect(v.zoom).toBeLessThan(0.5);
    expect(v.y + 1000 * v.zoom).toBeLessThanOrEqual(600 - 100);
    expect(v.y).toBeGreaterThanOrEqual(0);
  });

  it('ser bort fra en overlejring som diagrammet ikke kommer ud for', () => {
    const v = fitInto(BOUNDS, [MINIMAP], OPTIONS);
    expect(v.zoom).toBeCloseTo(0.5, 5);
  });

  it('tæller en overlejring med, når et bredt diagram når ud til den', () => {
    const wide = { x: 0, y: 0, width: 1900, height: 1000 };
    const v = fitInto(wide, [MINIMAP], OPTIONS);
    expect(v.y + 1000 * v.zoom).toBeLessThanOrEqual(600 - 180);
  });

  it('lægger toppen ved kanten, når diagrammet ikke kan rummes', () => {
    const huge = { x: 0, y: 0, width: 400, height: 9000 };
    const v = fitInto(huge, [HINTS], OPTIONS);
    expect(v.zoom).toBe(0.2);
    expect(v.y).toBe(48);
  });
});
