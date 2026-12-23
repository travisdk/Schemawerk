// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, Rect } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { findFreeSpot, occupiedRects } from './free-spot';
import { rectsOverlap } from './geometry';
import { spotInLanes } from './lane-spot';
import { placementPoint } from './type-kit';

const size = { width: 96, height: 64 };
const at = (viewport: Rect) => placementPoint({ viewport } as EditorContext, size);
const free = (occupied: readonly Rect[], spot: { x: number; y: number }, s = size) =>
  !occupied.some((r) => rectsOverlap(r, { ...spot, ...s }, 11));

describe('placering af nye elementer', () => {
  it('lægger elementet midt i det synlige lærred, også når et panel gør det smallere', () => {
    expect(findFreeSpot([], at({ x: 0, y: 0, width: 1200, height: 800 }), size)).toEqual({
      x: 552,
      y: 368,
    });
    // Med panelet er udsnittet 240 smallere, så midten flytter 120 til venstre.
    expect(findFreeSpot([], at({ x: 0, y: 0, width: 960, height: 800 }), size)).toEqual({
      x: 432,
      y: 368,
    });
  });

  it('flytter til den nærmeste ledige plads, også opad og til venstre', () => {
    const taken = { x: 400, y: 368, width: 160, height: 200 };
    const spot = findFreeSpot([taken], { x: 432, y: 368 }, size);
    expect(free([taken], spot)).toBe(true);
    expect(spot).toEqual({ x: 432, y: 288 });
  });

  it('finder altid en ledig plads, også i en tæt stak', () => {
    const occupied: Rect[] = [];
    for (let i = 0; i < 80; i++) {
      const spot = findFreeSpot(occupied, { x: 0, y: 0 }, size);
      expect(free(occupied, spot)).toBe(true);
      occupied.push({ ...spot, ...size });
    }
  });

  it('lægger ikke en beholder hen over elementer', () => {
    const elements = [
      { x: 0, y: 0, width: 96, height: 64 },
      { x: 300, y: 0, width: 96, height: 64 },
    ];
    const zone = { width: 240, height: 160 };
    const spot = findFreeSpot(elements, { x: 80, y: -40 }, zone);
    expect(free(elements, spot, zone)).toBe(true);
  });

  it('regner beholdere som optagede, undtagen dem det nye skal ligge i', () => {
    const shown = new Map([
      ['zone', { x: 0, y: 0, width: 400, height: 300 }],
      ['legend', { x: 500, y: 0, width: 10, height: 10, virtual: true }],
    ]);
    expect(occupiedRects(shown)).toHaveLength(1);
    expect(occupiedRects(shown, new Set(['zone']))).toHaveLength(0);
  });

  it('gør en figur til medlem af en bane eller lægger den helt udenfor', () => {
    const lanes = new Map([['l', { x: 0, y: 0, width: 200, height: 400 }]]);
    expect(spotInLanes([], lanes, { x: 48, y: 48 }, size).lane).toBe('l');
    const outside = spotInLanes([], lanes, { x: 176, y: 48 }, size);
    expect(outside.lane).toBeNull();
    expect(free([...lanes.values()], outside.at)).toBe(true);
  });
});
