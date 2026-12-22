// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { layoutDfd, elementData, flowData } from './layout';
import { setNotation } from './notation';
import { build, nested, found } from './test-utils';

describe('layout', () => {
  it('viser kun det åbne niveau', () => {
    const top = layoutDfd(nested());
    expect([...top.nodes.keys()]).toEqual(['sys', 'kunde']);
    expect([...top.edges.keys()]).toEqual(['ind', 'ud']);
    expect(elementData(found(top.nodes.get('sys')))).toMatchObject({
      number: '0',
      decomposed: true,
    });
  });

  it('viser underdiagrammet med ramme og forælderens strømme på kanten', () => {
    const layout = layoutDfd(nested(), { scope: 'sys' });
    expect([...layout.nodes.keys()]).toEqual(['frame', 'port:ind', 'port:ud', 'a', 'b', 'lager']);
    expect([...layout.edges.keys()]).toEqual(['gem', 'læs', 'ind-a']);
    expect(layout.edges.get('ind-a')).toMatchObject({ source: 'port:ind', target: 'a' });
    expect(found(layout.nodes.get('port:ind')).data).toMatchObject({ input: true, missing: false });
    expect(found(layout.nodes.get('port:ud')).data).toMatchObject({ input: false, missing: true });
  });

  it('gør Yourdon-processer til cirkler og Gane & Sarson til rektangler', () => {
    const doc = build([['p', 'p']]);
    const circle = found(layoutDfd(doc).nodes.get('p'));
    expect(circle.width).toBe(circle.height);
    const gane = found(setNotation(doc, 'gane-sarson')).apply(doc).doc;
    const box = found(layoutDfd(gane).nodes.get('p'));
    expect(box.width).toBeGreaterThan(box.height);
  });

  it('mærker en strøm uden proces med en advarsel', () => {
    const doc = build(
      [
        ['x', 'e'],
        ['d', 's'],
      ],
      [['f', 'x', 'd']],
    );
    expect(flowData(found(layoutDfd(doc).edges.get('f'))).warning).toMatch(/process|proces/i);
  });
});
