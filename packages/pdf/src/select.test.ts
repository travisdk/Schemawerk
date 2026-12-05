// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { LayoutResult } from '@schemawerk/core';
import { selectLayout } from './select';

const node = (id: string, x: number) => ({ id, x, y: 0, width: 100, height: 40, data: {} });
const edge = (id: string, source: string, target: string, linePath?: string) => ({
  id,
  source,
  target,
  sourcePoint: { x: 100, y: 20 },
  targetPoint: { x: 200, y: 20 },
  data: linePath ? { linePath } : {},
});
const layout: LayoutResult = {
  nodes: new Map([node('a', 0), node('b', 200), node('c', 400)].map((n) => [n.id, n])),
  edges: new Map(
    [edge('ab', 'a', 'b', 'M100,20 L150,90 L200,20'), edge('bc', 'b', 'c')].map((e) => [e.id, e]),
  ),
  bounds: { x: 0, y: 0, width: 500, height: 90 },
};

describe('selectLayout', () => {
  it('tager markerede noder og forbindelserne mellem dem med linjeføringen i udsnittet', () => {
    const result = selectLayout(layout, ['a', 'b']);
    expect([...result.nodes.keys()]).toEqual(['a', 'b']);
    expect([...result.edges.keys()]).toEqual(['ab']);
    expect(result.bounds).toEqual({ x: 0, y: 0, width: 300, height: 90 });
  });

  it('tager en markeret forbindelses ender med', () => {
    expect([...selectLayout(layout, ['bc']).nodes.keys()]).toEqual(['b', 'c']);
  });

  it('afviser en tom markering', () => {
    expect(() => selectLayout(layout, [])).toThrow(/selected/);
  });
});
