// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramEdge, NodeLayout } from '@schemawerk/core';
import { labelProblems } from './label-checks';
import { layoutWithLabels } from './label-placement';
import type { EndStyle } from './end-shapes';
import { routeEdges } from './route-edges';
import type { Routing } from './relations';

const node = (id: string, x: number, y: number): [string, NodeLayout] => [
  id,
  { id, x, y, width: 140, height: 80, data: {} },
];

function laidOut(angle: number, routing: Routing, ends: [EndStyle, EndStyle], parallel: boolean) {
  const rad = (angle * Math.PI) / 180;
  const nodes = new Map([
    node('a', 0, 0),
    node('b', Math.round(Math.cos(rad) * 300), Math.round(Math.sin(rad) * 240)),
  ]);
  const edge = (id: string): DiagramEdge => ({
    id,
    type: 'r',
    source: 'a',
    target: 'b',
    data: { label: 'indeholder', sourceLabel: '1..* ejer', targetLabel: '0..*' },
  });
  const routed = routeEdges(
    parallel ? [edge('e1'), edge('e2')] : [edge('e1')],
    nodes,
    () => ({
      style: { line: 'solid', sourceEnd: ends[0], targetEnd: ends[1], labels: 'all' },
    }),
    () => routing,
  );
  return layoutWithLabels(nodes, routed, nodes);
}

describe('placering af relationstekster', () => {
  const cases = (['straight', 'orthogonal'] as const).flatMap((routing) =>
    [false, true].map((parallel) => [routing, parallel] as const),
  );

  it.each(cases)('dækker intet ved nogen vinkel (%s, parallelle: %s)', (routing, parallel) => {
    for (let angle = 0; angle < 360; angle += 15)
      for (const ends of [
        ['filled-diamond', 'arrow'],
        ['triangle', 'zero-or-more'],
      ] as const) {
        const layout = laidOut(angle, routing, [...ends], parallel);
        const found = labelProblems(layout.edges.values(), layout.nodes.values());
        expect(found, `${angle}° ${ends.join('/')}`).toEqual([]);
      }
  });

  it('tager teksterne med i diagrammets grænser', () => {
    const { bounds, nodes } = laidOut(0, 'straight', ['none', 'none'], false);
    const top = Math.min(...[...nodes.values()].map((n) => n.y));
    expect(bounds.y).toBeLessThanOrEqual(top);
  });
});
