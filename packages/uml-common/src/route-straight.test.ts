// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramEdge } from '@schemawerk/core';
import { AUTO_ORTHOGONAL_LIMIT } from '@schemawerk/core';
import { DOCUMENT_STYLE, documentRouting } from './route-edges';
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

describe('automatisk linjeføring', () => {
  const doc = (count: number, routing?: 'straight' | 'orthogonal'): DiagramDocument =>
    ({
      nodes: Array.from({ length: count }, (_, i) => ({
        id: `n${i}`,
        type: 'x',
        text: '',
        data: {},
      })),
      edges: [],
      styles: routing ? { [DOCUMENT_STYLE]: { routing } } : {},
    }) as unknown as DiagramDocument;

  it('giver rette vinkler i små diagrammer og lige linjer i store', () => {
    expect(documentRouting(doc(AUTO_ORTHOGONAL_LIMIT))).toBe('orthogonal');
    expect(documentRouting(doc(AUTO_ORTHOGONAL_LIMIT + 1))).toBe('straight');
  });

  it('følger diagrammets eget valg', () => {
    expect(documentRouting(doc(3, 'straight'))).toBe('straight');
    expect(documentRouting(doc(500, 'orthogonal'))).toBe('orthogonal');
  });
});
