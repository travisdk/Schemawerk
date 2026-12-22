// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { EdgeLayout, LayoutResult, NodeLayout } from '@schemawerk/core';
import { layoutQuality } from './layout-quality';

const node = (id: string, x: number, y: number, width = 100, height = 60): NodeLayout =>
  ({ id, x, y, width, height }) as NodeLayout;
/** En lige forbindelse fra (x1, y1) til (x2, y2) uden ender og tekster. */
function line(id: string, source: string, target: string, [x1, y1, x2, y2]: number[]): EdgeLayout {
  const [from, to] = [
    { x: x1 ?? 0, y: y1 ?? 0 },
    { x: x2 ?? 0, y: y2 ?? 0 },
  ];
  const data = {
    linePath: `M ${from.x} ${from.y} L ${to.x} ${to.y}`,
    sourcePoint: from,
    targetPoint: to,
    sourceEnd: 'none',
    targetEnd: 'none',
    label: '',
    sourceLabel: '',
    targetLabel: '',
  };
  return { id, source, target, sourcePoint: from, targetPoint: to, data };
}
const layout = (nodes: NodeLayout[], edges: EdgeLayout[]): LayoutResult =>
  ({
    nodes: new Map(nodes.map((n) => [n.id, n])),
    edges: new Map(edges.map((e) => [e.id, e])),
  }) as unknown as LayoutResult;

describe('layoutQuality', () => {
  it('tæller en linje gennem et element og elementer oven i hinanden', () => {
    const q = layoutQuality(
      layout(
        [node('a', 0, 0), node('b', 400, 0), node('c', 200, 0), node('d', 250, 20)],
        [line('1', 'a', 'b', [100, 30, 400, 30])],
      ),
    );
    expect(q.edgesThroughNodes).toBe(2);
    expect(q.nodeOverlaps).toBe(1);
    expect(q.width).toBe(500);
  });

  it('tæller krydsninger og forbindelser der deler et stykke', () => {
    const q = layoutQuality(
      layout(
        [node('a', 0, 0), node('b', 0, 400), node('c', 400, 0), node('d', 400, 400)],
        [
          line('1', 'a', 'd', [50, 60, 450, 400]),
          line('2', 'c', 'b', [450, 60, 50, 400]),
          line('3', 'a', 'c', [100, 30, 400, 30]),
          line('4', 'c', 'a', [400, 30, 100, 30]),
        ],
      ),
    );
    expect(q.crossings).toBe(1);
    expect(q.overlappingEdges).toBe(1);
  });
});
