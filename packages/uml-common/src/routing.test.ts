// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramEdge } from '@diagrammix/core';
import { connectNodes } from './freeform';
import { distance } from './geometry';
import {
  exitPoint,
  parallelOffsets,
  routeRelation,
  routeSelfLoop,
  type Outline,
} from './relations';
import { routeEdges } from './route-edges';

const style = { line: 'solid', sourceEnd: 'none', targetEnd: 'arrow', labels: 'name' } as const;
const labels = { label: 'x', sourceLabel: '', targetLabel: '' };

describe('klipning til omrids', () => {
  it('rammer ellipsens og rombens kant, ikke det omsluttende rektangel', () => {
    const ellipse: Outline = { x: 0, y: 0, width: 100, height: 50, shape: 'ellipse' };
    const diagonal = exitPoint(ellipse, { x: 50, y: 25 }, { x: 150, y: 75 });
    const nx = (diagonal.x - 50) / 50;
    const ny = (diagonal.y - 25) / 25;
    expect(nx * nx + ny * ny).toBeCloseTo(1, 2);
    expect(diagonal.x).toBeLessThan(100);
    const diamond: Outline = { x: 0, y: 0, width: 40, height: 40, shape: 'diamond' };
    const p = exitPoint(diamond, { x: 20, y: 20 }, { x: 100, y: 100 });
    expect(Math.abs(p.x - 20) / 20 + Math.abs(p.y - 20) / 20).toBeCloseTo(1, 2);
    expect(
      exitPoint({ x: 0, y: 0, width: 100, height: 50 }, { x: 50, y: 25 }, { x: 500, y: 25 }),
    ).toEqual({ x: 100, y: 25 });
  });
});

describe('parallelle relationer og løkker', () => {
  const edges = [
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'ba', source: 'b', target: 'a' },
    { id: 'c', source: 'a', target: 'c' },
    { id: 'aa1', source: 'a', target: 'a' },
    { id: 'aa2', source: 'a', target: 'a' },
  ];

  it('giver modsatrettede kanter hver sin side og enlige kanter ingen forskydning', () => {
    const offsets = parallelOffsets(edges);
    expect(offsets.get('c')).toBe(0);
    expect(offsets.get('aa1')).toBe(0);
    expect(offsets.get('aa2')).toBe(1);
    const a = { x: 0, y: 0, width: 100, height: 60 };
    const b = { x: 300, y: 0, width: 100, height: 60 };
    const ab = routeRelation(a, b, style, labels, { offset: offsets.get('ab') ?? 0 });
    const ba = routeRelation(b, a, style, labels, { offset: offsets.get('ba') ?? 0 });
    expect(ab.sourcePoint.y).not.toBeCloseTo(30);
    expect(Math.abs(ab.sourcePoint.y - ba.targetPoint.y)).toBeGreaterThan(10);
    expect(ab.sourcePoint.x).toBeCloseTo(100);
  });

  it('tegner en løkke fra og til samme node med pil og tekst over hjørnet', () => {
    const node = { x: 0, y: 0, width: 120, height: 50 };
    const loop = routeSelfLoop(node, style, labels);
    expect(loop.linePath).toMatch(/^M .* C /);
    expect(loop.sourcePoint.y).toBeCloseTo(0);
    expect(loop.targetPoint.x).toBeCloseTo(120);
    expect(loop.targetShape.path).not.toBe('');
    expect(loop.labelPoint.y).toBeLessThan(0);
    expect(
      distance(routeSelfLoop(node, style, labels, 1).labelPoint, loop.labelPoint),
    ).toBeGreaterThan(5);
  });

  it('routeEdges bruger typens udseende, faste tekster og springer ukendte over', () => {
    const outlines = new Map<string, Outline>([
      ['a', { x: 0, y: 0, width: 100, height: 50 }],
      ['b', { x: 300, y: 0, width: 100, height: 50, shape: 'ellipse' }],
    ]);
    const docEdges: DiagramEdge[] = [
      { id: 'e1', type: 'inc', source: 'a', target: 'b', data: { label: 'ignoreres' } },
      { id: 'e2', type: 'ukendt', source: 'a', target: 'b', data: {} },
      { id: 'e3', type: 'inc', source: 'a', target: 'zz', data: {} },
    ];
    const result = routeEdges(docEdges, outlines, (e) =>
      e.type === 'inc'
        ? { style: { ...style, labels: 'none' }, fixedLabel: '«include»' }
        : undefined,
    );
    expect([...result.keys()]).toEqual(['e1']);
    expect((result.get('e1')?.data as { label: string }).label).toBe('«include»');
  });

  it('connectNodes kan tillade løkker og dubletter', () => {
    const doc = {
      id: 'd',
      diagramType: 't',
      schemaVersion: 1,
      styles: {},
      metadata: { title: '', createdAt: '', modifiedAt: '' },
      nodes: [{ id: 'a', type: 'x', text: '', data: {} }],
      edges: [{ id: 'l', type: 't', source: 'a', target: 'a', data: {} }],
    };
    expect(connectNodes(doc, { type: 't', source: 'a', target: 'a' })).toBeNull();
    expect(
      connectNodes(doc, { type: 't', source: 'a', target: 'a' }, { allowSelf: true }),
    ).toBeNull();
    expect(
      connectNodes(
        doc,
        { type: 't', source: 'a', target: 'a' },
        { allowSelf: true, allowDuplicate: true },
      ),
    ).not.toBeNull();
  });
});

describe('rækkefølge og udfyldt pil', () => {
  it('reorderNode og reorderEdge flytter og kan fortrydes', async () => {
    const { reorderEdge, reorderNode } = await import('./freeform');
    const doc = {
      id: 'd',
      diagramType: 't',
      schemaVersion: 1,
      styles: {},
      metadata: { title: '', createdAt: '', modifiedAt: '' },
      nodes: ['a', 'b', 'c'].map((id) => ({ id, type: 'x', text: id, data: {} })),
      edges: ['e1', 'e2'].map((id) => ({ id, type: 'x', source: 'a', target: 'b', data: {} })),
    };
    const moved = reorderNode(doc, 'a', 2);
    const result = moved?.apply(doc);
    expect(result?.doc.nodes.map((n) => n.id)).toEqual(['b', 'c', 'a']);
    expect(result && result.inverse.apply(result.doc).doc).toEqual(doc);
    expect(reorderNode(doc, 'a', 0)).toBeNull();
    expect(
      reorderEdge(doc, 'e2', 0)
        ?.apply(doc)
        .doc.edges.map((e) => e.id),
    ).toEqual(['e2', 'e1']);
  });

  it('filled-arrow er udfyldt og afkorter linjen', async () => {
    const { endShape } = await import('./relations');
    const r = endShape('filled-arrow', { x: 100, y: 0 }, { x: 1, y: 0 });
    expect(r.shape.fill).toBe('stroke');
    expect(r.lineEnd.x).toBeLessThan(100);
  });
});

describe('modsatrettede forbindelser med rette vinkler', () => {
  it('ligger side om side med navnene på hver sin yderside', () => {
    const outlines = new Map<string, Outline>([
      ['a', { x: 0, y: 0, width: 100, height: 40 }],
      ['b', { x: 0, y: 200, width: 100, height: 40 }],
    ]);
    const edges: DiagramEdge[] = [
      { id: 'frem', type: 't', source: 'a', target: 'b', data: { label: 'start' } },
      { id: 'tilbage', type: 't', source: 'b', target: 'a', data: { label: 'stop' } },
    ];
    const result = routeEdges(
      edges,
      outlines,
      () => ({ style }),
      () => 'orthogonal',
    );
    const geometry = (id: string) =>
      result.get(id)?.data as unknown as { labelPoint: { x: number }; sourcePoint: { x: number } };
    const frem = geometry('frem');
    const tilbage = geometry('tilbage');
    expect(frem.sourcePoint.x).not.toBe(tilbage.sourcePoint.x);
    const left = frem.sourcePoint.x < tilbage.sourcePoint.x ? frem : tilbage;
    const right = left === frem ? tilbage : frem;
    expect(left.labelPoint.x).toBeLessThan(left.sourcePoint.x);
    expect(right.labelPoint.x).toBeGreaterThan(right.sourcePoint.x);
  });
});
