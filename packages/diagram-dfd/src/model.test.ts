// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { levelOf, nodeById, numberOf, parentFlows, subtree } from './model';
import { build, nested, found } from './test-utils';

const number = (doc: ReturnType<typeof nested>, id: string) =>
  numberOf(doc, found(nodeById(doc, id)));

describe('niveauer og numre', () => {
  it('nummererer kontekstdiagrammets proces 0 og delprocesserne 1, 2 og 1.1', () => {
    const doc = build([
      ['sys', 'p'],
      ['a', 'p', 'sys'],
      ['b', 'p', 'sys'],
      ['aa', 'p', 'a'],
      ['d', 's', 'sys'],
    ]);
    expect(['sys', 'a', 'b', 'aa', 'd'].map((id) => number(doc, id))).toEqual([
      '0',
      '1',
      '2',
      '1.1',
      'D1',
    ]);
  });

  it('nummererer flere processer øverst 1, 2 og deres delprocesser 1.1', () => {
    const doc = build([
      ['x', 'p'],
      ['y', 'p'],
      ['a', 'p', 'y'],
    ]);
    expect(['x', 'y', 'a'].map((id) => number(doc, id))).toEqual(['1', '2', '2.1']);
  });

  it('kender niveauet for en strøm og forælderens strømme på kanten', () => {
    const doc = nested();
    const edge = (id: string) => found(doc.edges.find((e) => e.id === id));
    expect(levelOf(doc, edge('ind'))).toBeNull();
    expect(levelOf(doc, edge('gem'))).toBe('sys');
    expect(edge('ind-a')).toMatchObject({ source: 'kunde', target: 'a' });
    expect(edge('ind-a').data).toMatchObject({ level: 'sys', boundary: 'ind' });
    expect(parentFlows(doc, 'sys').map((f) => [f.edge.id, f.input])).toEqual([
      ['ind', true],
      ['ud', false],
    ]);
    expect([...subtree(doc, 'sys')]).toEqual(['sys', 'a', 'b', 'lager']);
  });
});
