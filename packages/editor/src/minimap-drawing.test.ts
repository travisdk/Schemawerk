// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { ColorChoice, EdgeLayout, LayoutResult, NodeLayout } from '@schemawerk/core';
import { buildDrawing } from './minimap-drawing';

const node = (id: string, extra: Partial<NodeLayout> = {}): NodeLayout => ({
  id,
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  data: {},
  ...extra,
});

const edge = (id: string): EdgeLayout => ({
  id,
  source: 'a',
  target: 'b',
  sourcePoint: { x: 0, y: 0 },
  targetPoint: { x: 20, y: 5 },
  data: {},
});

const layout = (nodes: NodeLayout[], edges: EdgeLayout[]): LayoutResult => ({
  nodes: new Map(nodes.map((n) => [n.id, n])),
  edges: new Map(edges.map((e) => [e.id, e])),
  bounds: { x: 0, y: 0, width: 20, height: 10 },
});

const choices: ColorChoice[] = [{ id: 'blue', label: 'Blå', light: '#aaccff', dark: '#223355' }];

describe('buildDrawing', () => {
  it('uden overview: kasser, rammer og lige linjer, samlet i få stier', () => {
    const drawing = buildDrawing(
      {},
      layout([node('a'), node('b'), node('f', { passThrough: true })], [edge('1'), edge('2')]),
      'light',
    );
    expect(drawing.fills).toHaveLength(1);
    expect(drawing.frames).toHaveLength(1);
    expect(drawing.edges).toEqual([
      { d: 'M0 0L20 5M0 0L20 5', color: null, weight: 1, dashed: false },
    ]);
  });

  it('bruger elementets palet-farve efter temaet', () => {
    const doc = layout([node('a', { data: { color: 'blue' } })], []);
    expect(buildDrawing({ colorChoices: choices }, doc, 'light').fills[0]?.color).toBe('#aaccff');
    expect(buildDrawing({ colorChoices: choices }, doc, 'dark').fills[0]?.color).toBe('#223355');
  });

  it('bruger typens forbindelser og udelader dem der giver null', () => {
    const drawing = buildDrawing(
      {
        overview: {
          edge: (e) =>
            e.id === '1'
              ? { path: 'M1 1', tone: { light: 'red', dark: 'pink' }, weight: 2, dashed: true }
              : null,
        },
      },
      layout([], [edge('1'), edge('2')]),
      'dark',
    );
    expect(drawing.edges).toEqual([{ d: 'M1 1', color: 'pink', weight: 2, dashed: true }]);
  });

  it('tegner yderste rammer først (efter zIndex)', () => {
    const drawing = buildDrawing(
      {},
      layout(
        [
          node('inner', { x: 5, passThrough: true, zIndex: 2 }),
          node('outer', { passThrough: true, zIndex: 1 }),
        ],
        [],
      ),
      'light',
    );
    expect(drawing.frames[0]?.d.startsWith('M0 0')).toBe(true);
  });
});
