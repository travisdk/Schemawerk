// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { toolbarAnchor } from './toolbar-anchor';

describe('toolbarAnchor', () => {
  it('lægger værktøjslinjen ved siden af en lodret linje, væk fra navnet', () => {
    const anchor = toolbarAnchor('M 70 78 L 70 152', { x: 70, y: 104 }, { x: 110, y: 104 });
    expect(anchor.away.x).toBe(-1);
    expect(anchor.point).toEqual({ x: 50, y: 104 });
  });

  it('lægger den over en vandret linje, når navnet står under', () => {
    const anchor = toolbarAnchor('M 0 0 L 200 0', { x: 100, y: 0 }, { x: 100, y: 16 });
    expect(anchor.point).toEqual({ x: 100, y: -20 });
  });

  it('lægger den under en vandret linje, når navnet står ud for den (fx en besked til sig selv)', () => {
    const anchor = toolbarAnchor('M 0 0 L 40 0 L 40 30 L 0 30', { x: 0, y: 0 }, { x: 60, y: 0 });
    expect(anchor.point).toEqual({ x: 0, y: 20 });
  });

  it('bruger det stykke af en knækket linje, midtpunktet ligger på', () => {
    const path = 'M 0 0 L 0 50 L 200 50 L 200 100';
    const anchor = toolbarAnchor(path, { x: 100, y: 50 }, { x: 100, y: 38 });
    expect(anchor.point).toEqual({ x: 100, y: 70 });
  });

  it('går vinkelret ud fra en skrå linje', () => {
    const anchor = toolbarAnchor('M 0 0 L 100 100', { x: 50, y: 50 }, { x: 60, y: 40 });
    expect(anchor.away.x + anchor.away.y).toBeCloseTo(0);
    expect(anchor.away.x).toBeLessThan(0);
  });

  it('lægger den over en løkke til sig selv', () => {
    const anchor = toolbarAnchor('M 0 0 C 0 -40, 40 0, 40 0', { x: 30, y: -30 }, { x: 30, y: -30 });
    expect(anchor.point).toEqual({ x: 30, y: -50 });
  });
});
