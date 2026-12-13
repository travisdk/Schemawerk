// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramEdge } from '@schemawerk/core';
import { spread, spreadEnds, straightContext, straightPoints } from './route-straight';

const edge = (id: string, source: string, target: string): DiagramEdge => ({
  id,
  type: 'x',
  source,
  target,
  data: {},
});

describe('lige linjer', () => {
  it('spreder endepunkter med mindst 20 px imellem inden for siden', () => {
    expect(spread([50, 50, 50], 0, 100)).toEqual([30, 50, 70]);
    expect(spread([0, 0], 10, 100)).toEqual([10, 30]);
  });

  it('giver flere forbindelser til samme side hver sit punkt', () => {
    const outlines = new Map([
      ['top', { x: 100, y: 0, width: 200, height: 60 }],
      ['a', { x: 0, y: 200, width: 100, height: 60 }],
      ['b', { x: 300, y: 200, width: 100, height: 60 }],
    ]);
    const ends = spreadEnds([edge('1', 'a', 'top'), edge('2', 'b', 'top')], outlines);
    const [p, q] = [ends.get('1')?.target, ends.get('2')?.target];
    expect(p?.y).toBe(60);
    expect(q?.y).toBe(60);
    expect(Math.abs((p?.x ?? 0) - (q?.x ?? 0))).toBeGreaterThanOrEqual(20);
  });

  it('fører en linje uden om et element den ellers ville gå igennem', () => {
    const outlines = new Map([
      ['a', { x: 0, y: 0, width: 100, height: 60 }],
      ['wall', { x: 200, y: -40, width: 100, height: 140 }],
      ['b', { x: 400, y: 0, width: 100, height: 60 }],
    ]);
    const e = edge('1', 'a', 'b');
    const points = straightPoints(
      e,
      { source: { x: 100, y: 30 }, target: { x: 400, y: 30 } },
      straightContext(outlines),
    );
    expect(points.length).toBeGreaterThan(2);
    for (const p of points.slice(1, -1)) expect(p.y < -40 || p.y > 100).toBe(true);
  });
});
