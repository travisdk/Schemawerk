// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { arrangeLayered, type ArrangeEdge, type ArrangeNode } from './arrange';
import { fitLayer } from './arrange-coords';
import { orderLayers } from './arrange-order';
import { packComponents, splitComponents } from './arrange-pack';
import { acyclicPairs, assignLayers } from './arrange-ranks';

const box = (id: string, width = 100, height = 60): ArrangeNode => ({ id, width, height });
const up = (source: string, target: string): ArrangeEdge => ({ source, target, direction: 'up' });
const none = (source: string, target: string): ArrangeEdge => ({
  source,
  target,
  direction: 'none',
});

describe('lag', () => {
  it('bryder cykler, så hver kant kun peger én vej', () => {
    const pairs = acyclicPairs(['a', 'b', 'c'], [up('b', 'a'), up('c', 'b'), up('a', 'c')]);
    expect([...pairs.values()].flat()).toHaveLength(2);
  });

  it('lægger overklassen over og fylder højst et lag til grænsen', () => {
    const nodes = ['top', 'a', 'b', 'c'].map((id) => box(id));
    const edges = ['a', 'b', 'c'].map((id) => up(id, 'top'));
    const layers = assignLayers(nodes, edges, 250, 50);
    expect(layers.get('top')).toBe(0);
    expect(['a', 'b', 'c'].map((id) => layers.get(id))).toEqual([1, 1, 2]);
  });

  it('lægger noder uden retningskrav i samme lag som naboen', () => {
    const layers = assignLayers([box('a'), box('b')], [none('a', 'b')], 1000, 50);
    expect(layers.get('a')).toBe(layers.get('b'));
  });
});

describe('rækkefølge', () => {
  it('fjerner en krydsning mellem to lag', () => {
    const down = new Map([
      ['a', ['y']],
      ['b', ['x']],
    ]);
    const upward = new Map([
      ['x', ['b']],
      ['y', ['a']],
    ]);
    const layers = orderLayers(
      [
        ['a', 'b'],
        ['x', 'y'],
      ],
      { up: upward, down, flat: new Map() },
    );
    const at = (id: string) => layers.flat().indexOf(id);
    expect(at('a') < at('b')).toBe(at('y') < at('x'));
  });

  it('lægger forbundne noder i samme lag ved siden af hinanden', () => {
    const flat = new Map([
      ['a', ['c']],
      ['c', ['a']],
    ]);
    const [layer] = orderLayers([['a', 'b', 'c']], { up: new Map(), down: new Map(), flat });
    expect(Math.abs((layer?.indexOf('a') ?? 0) - (layer?.indexOf('c') ?? 0))).toBe(1);
  });
});

describe('koordinater', () => {
  it('holder mindsteafstanden og flytter samlet mindst muligt', () => {
    expect(fitLayer([0, 0], [1, 1], [100])).toEqual([-50, 50]);
    expect(fitLayer([0, 300], [1, 1], [100])).toEqual([0, 300]);
  });
});

describe('pakning', () => {
  it('deler i usammenhængende dele og lægger dem uden overlap', () => {
    const nodes = [box('a'), box('b'), box('c')];
    const parts = splitComponents(nodes, [none('a', 'b')]);
    expect(parts.map((p) => p.nodes.map((n) => n.id))).toEqual([['a', 'b'], ['c']]);
    const placed = packComponents(
      parts.map((p) => ({
        nodes: p.nodes,
        positions: new Map(p.nodes.map((n, i) => [n.id, { x: i * 200, y: 0 }])),
      })),
      1.8,
      40,
      40,
    );
    const c = placed.get('c') ?? { x: 0, y: 0 };
    expect(c.x >= 340 || c.y >= 100).toBe(true);
  });
});

describe('arrangeLayered', () => {
  const nodes = ['base', 'a', 'b', 'c', 'd', 'e', 'f'].map((id) => box(id, 160, 80));
  const edges = [
    ...['a', 'b', 'c'].map((id) => up(id, 'base')),
    none('a', 'd'),
    none('d', 'e'),
    none('b', 'f'),
  ];

  it('giver det samme resultat hver gang', () => {
    expect([...arrangeLayered(nodes, edges)]).toEqual([...arrangeLayered(nodes, edges)]);
  });

  it('lægger ingen elementer oven i hinanden', () => {
    const at = arrangeLayered(nodes, edges);
    const rects = nodes.map((n) => ({
      ...(at.get(n.id) ?? { x: 0, y: 0 }),
      w: n.width,
      h: n.height,
    }));
    for (const [i, r] of rects.entries())
      for (const s of rects.slice(i + 1))
        expect(r.x < s.x + s.w && s.x < r.x + r.w && r.y < s.y + s.h && s.y < r.y + r.h).toBe(
          false,
        );
  });
});
