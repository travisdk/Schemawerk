// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramEdge, NodeLayout } from '@schemawerk/core';
import { distance } from './geometry';
import { layoutWithLabels } from './label-placement';
import { routeEdges } from './route-edges';

describe('navne på retvinklede linjer', () => {
  it('ligger på linjens første segment, tæt ved udgangspunktet', () => {
    const nodes = new Map<string, NodeLayout>([
      ['a', { id: 'a', x: 0, y: 0, width: 140, height: 80, data: {} }],
      ['b', { id: 'b', x: 320, y: 260, width: 140, height: 80, data: {} }],
    ]);
    const edge: DiagramEdge = {
      id: 'e',
      type: 'r',
      source: 'a',
      target: 'b',
      data: { label: 'bruger' },
    };
    const routed = routeEdges(
      [edge],
      nodes,
      () => ({ style: { line: 'solid', sourceEnd: 'none', targetEnd: 'arrow', labels: 'all' } }),
      () => 'orthogonal',
    );
    const layout = layoutWithLabels(nodes, routed, nodes);
    const g = layout.edges.get('e')?.data as unknown as {
      labelPoint: { x: number; y: number };
      sourcePoint: { x: number; y: number };
      targetPoint: { x: number; y: number };
      linePath: string;
    };
    // Linjen har knæk (flere L-stykker), så teksten skal blive på det første stykke.
    expect((g.linePath.match(/L/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(distance(g.labelPoint, g.sourcePoint)).toBeLessThan(
      distance(g.labelPoint, g.targetPoint),
    );
    expect(distance(g.labelPoint, g.sourcePoint)).toBeLessThan(60);
  });
});
