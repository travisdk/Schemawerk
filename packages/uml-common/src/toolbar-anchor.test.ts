// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { pickToolbarSpot, toolbarAnchor, toolbarCandidates } from './toolbar-anchor';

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

describe('pickToolbarSpot', () => {
  const size = { width: 50, height: 30 };
  const candidates = toolbarCandidates('M 0 100 L 200 100', { x: 100, y: 100 }, { x: 100, y: 89 });

  it('vælger den foretrukne plads, når den er fri', () => {
    expect(pickToolbarSpot(candidates, size, [])).toBe(0);
  });

  it('går forbi en plads, der dækker en nabolinjes tekst', () => {
    // Navnet står over linjen, så den foretrukne plads er under den (y 120–150): her står en anden beskeds tekst.
    const text = { x: 90, y: 125, width: 30, height: 14 };
    expect(pickToolbarSpot(candidates, size, [text])).toBeGreaterThan(0);
  });

  it('vælger pladsen med mindst overlap, når alle er optaget', () => {
    const wall = { x: -1000, y: -1000, width: 3000, height: 3000 };
    expect(pickToolbarSpot(candidates, size, [wall])).toBe(0);
  });
});
