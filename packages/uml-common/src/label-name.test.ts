// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { Point } from '@schemawerk/core';
import { fractionNear } from './label-line';
import { placeName } from './label-name';

const size = { width: 60, height: 16 };

const place = (
  points: Point[],
  options: { rightAngled?: boolean; nearSource?: boolean; blocked?: (p: Point) => number } = {},
) =>
  placeName({
    points,
    size,
    rightAngled: options.rightAngled ?? false,
    nearSource: options.nearSource ?? false,
    blocked: options.blocked ?? (() => 0),
  });

describe('navnets faste plads', () => {
  it.each([80, 200, 640])('midt over en vandret linje på %d', (length) => {
    const at = place([
      { x: 0, y: 100 },
      { x: length, y: 100 },
    ]);
    expect(at).toEqual({ x: length / 2, y: 100 - 5 - 8 });
  });

  it('til højre for en lodret linje, uanset retningen', () => {
    for (const points of [
      [
        { x: 10, y: 0 },
        { x: 10, y: 300 },
      ],
      [
        { x: 10, y: 300 },
        { x: 10, y: 0 },
      ],
    ])
      expect(place(points)).toEqual({ x: 10 + 5 + 30, y: 150 });
  });

  it('over en skrå linje, midtvejs', () => {
    const at = place([
      { x: 0, y: 0 },
      { x: 200, y: 200 },
    ]);
    expect(at.x).toBeGreaterThan(100);
    expect(at.y).toBeLessThan(100);
  });

  it('midt på det længste stykke af en retvinklet linje', () => {
    const at = place(
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 300 },
        { x: 120, y: 300 },
      ],
      { rightAngled: true },
    );
    expect(at).toEqual({ x: 75, y: 150 });
  });

  it('flytter kun så langt som nødvendigt mod den frie ende', () => {
    const line = [
      { x: 0, y: 100 },
      { x: 400, y: 100 },
    ];
    // Optaget fra midten og mod venstre: teksten går til højre, til den lige netop er fri.
    const at = place(line, { blocked: (p) => (p.x < 230 ? 1 : 0) });
    expect(at).toEqual({ x: 232, y: 87 });
  });

  it('en vagt ved en valg-rombe bliver ved kilden', () => {
    const at = place(
      [
        { x: 0, y: 0 },
        { x: 400, y: 0 },
      ],
      { nearSource: true },
    );
    expect(at.x).toBe(40);
  });

  it('andelen af længden findes ud fra et punkt ved linjen', () => {
    const bent = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    expect(fractionNear(bent, { x: 25, y: -12 })).toBeCloseTo(0.125);
    expect(fractionNear(bent, { x: 130, y: 50 })).toBeCloseTo(0.75);
    expect(fractionNear(bent, { x: 500, y: 900 })).toBe(1);
  });
});
