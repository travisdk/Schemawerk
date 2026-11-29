// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createDocument, type DiagramDocument } from '@diagrammix/core';
import { arrangeLayered } from './arrange';
import {
  addFreeNode,
  connectNodes,
  deleteElement,
  findFreeSpot,
  moveNodeTo,
  moveNodes,
  nodePosition,
} from './freeform';
import { clipToRect, rectsOverlap, snap } from './geometry';
import { endShape, routeRelation } from './relations';
import { copyElements, pasteElements } from './type-kit';

function doc(): DiagramDocument {
  return {
    ...createDocument({
      id: 'd',
      diagramType: 'test',
      title: 'T',
      now: '2026-01-01T00:00:00Z',
      nodes: [
        { id: 'a', type: 'box', text: 'A', data: { x: 0, y: 0 } },
        { id: 'b', type: 'box', text: 'B', data: { x: 200, y: 0 } },
        { id: 'c', type: 'box', text: 'C', data: { x: 0, y: 200 } },
      ],
      edges: [
        { id: 'ab', type: 'rel', source: 'a', target: 'b', data: {} },
        { id: 'ca', type: 'rel', source: 'c', target: 'a', data: {} },
      ],
    }),
    styles: { ab: { color: 'x' } },
  };
}

describe('geometri', () => {
  it('klipper en linje fra centrum til rektanglets kant', () => {
    const rect = { x: 0, y: 0, width: 100, height: 50 };
    expect(clipToRect(rect, { x: 500, y: 25 })).toEqual({ x: 100, y: 25 });
    expect(clipToRect(rect, { x: 50, y: -500 })).toEqual({ x: 50, y: 0 });
    const corner = clipToRect(rect, { x: 150, y: 75 });
    expect(corner.x).toBeCloseTo(100);
    expect(corner.y).toBeCloseTo(50);
  });

  it('snapper til gitteret og opdager overlap', () => {
    expect(snap(13)).toBe(16);
    expect(snap(-5)).toBe(-8);
    expect(
      rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 11, y: 0, width: 5, height: 5 }),
    ).toBe(false);
    expect(
      rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 11, y: 0, width: 5, height: 5 }, 2),
    ).toBe(true);
  });
});

describe('relationsender', () => {
  it('trekant og rombe afkorter linjen; pil gør ikke', () => {
    const tip = { x: 100, y: 0 };
    const dir = { x: 1, y: 0 };
    expect(endShape('arrow', tip, dir).lineEnd).toEqual(tip);
    expect(endShape('triangle', tip, dir).lineEnd.x).toBeLessThan(100);
    expect(endShape('triangle', tip, dir).shape.fill).toBe('background');
    expect(endShape('filled-diamond', tip, dir).shape.fill).toBe('stroke');
    expect(endShape('none', tip, dir).shape.path).toBe('');
  });

  it('routeRelation lægger endepunkter på omridset og tekster ved linjen', () => {
    const g = routeRelation(
      { x: 0, y: 0, width: 100, height: 60 },
      { x: 300, y: 0, width: 100, height: 60 },
      { line: 'solid', sourceEnd: 'diamond', targetEnd: 'arrow', labels: 'all' },
      { label: 'ejer', sourceLabel: '1', targetLabel: '*' },
    );
    expect(g.sourcePoint).toEqual({ x: 100, y: 30 });
    expect(g.targetPoint).toEqual({ x: 300, y: 30 });
    expect(g.labelPoint.x).toBeCloseTo(200);
    expect(g.labelPoint.y).toBeLessThan(30);
    expect(g.sourceLabelPoint.x).toBeLessThan(g.targetLabelPoint.x);
    expect(g.linePath.startsWith('M 122 30')).toBe(true);
  });
});

describe('fri placering', () => {
  it('flytter til gitteret, fortryder præcist og ignorerer uændret position', () => {
    const d = doc();
    const move = moveNodeTo(d, 'a', { x: 37, y: 41 });
    if (!move) throw new Error('forventede kommando');
    const { doc: moved, inverse } = move.apply(d);
    expect(nodePosition(moved.nodes[0] as never)).toEqual({ x: 40, y: 40 });
    expect(inverse.apply(moved).doc).toEqual(d);
    expect(moveNodeTo(d, 'a', { x: 2, y: -3 })).toBeNull();
    expect(moveNodes(d, new Map([['a', { x: 0, y: 0 }]]))).toBeNull();
  });

  it('tilføjer noder på gitteret', () => {
    const { command, nodeId } = addFreeNode({
      id: 'n',
      type: 'box',
      text: 'N',
      position: { x: 5, y: 9 },
    });
    const next = command.apply(doc()).doc;
    expect(next.nodes.find((n) => n.id === nodeId)?.data).toEqual({ x: 8, y: 8 });
  });

  it('forbinder noder men afviser løkker, ukendte noder og dubletter', () => {
    const d = doc();
    expect(connectNodes(d, { type: 'rel', source: 'a', target: 'a' })).toBeNull();
    expect(connectNodes(d, { type: 'rel', source: 'a', target: 'zz' })).toBeNull();
    expect(connectNodes(d, { type: 'rel', source: 'a', target: 'b' })).toBeNull();
    expect(connectNodes(d, { type: 'other', source: 'a', target: 'b' })).not.toBeNull();
    const back = connectNodes(d, { id: 'ba', type: 'rel', source: 'b', target: 'a' });
    expect(back?.command.apply(d).doc.edges.map((e) => e.id)).toEqual(['ab', 'ca', 'ba']);
  });

  it('sletter en node med dens kanter og stilarter, og kan fortrydes', () => {
    const d = doc();
    const command = deleteElement(d, 'a');
    if (!command) throw new Error('forventede kommando');
    const { doc: next, inverse } = command.apply(d);
    expect(next.nodes.map((n) => n.id)).toEqual(['b', 'c']);
    expect(next.edges).toEqual([]);
    expect(next.styles).toEqual({});
    expect(inverse.apply(next).doc).toEqual(d);
  });

  it('sletter en enkelt kant', () => {
    const next = deleteElement(doc(), 'ca')?.apply(doc()).doc;
    expect(next?.edges.map((e) => e.id)).toEqual(['ab']);
    expect(next?.nodes).toHaveLength(3);
  });

  it('finder en ledig plads når den ønskede er optaget', () => {
    const occupied = [{ x: 0, y: 0, width: 100, height: 100 }];
    const spot = findFreeSpot(occupied, { x: 0, y: 0 }, { width: 100, height: 100 });
    expect(rectsOverlap(occupied[0] as never, { ...spot, width: 100, height: 100 })).toBe(false);
    expect(findFreeSpot([], { x: 3, y: 3 }, { width: 10, height: 10 })).toEqual({ x: 0, y: 0 });
  });
});

describe('lagdelt arrangering', () => {
  it('lægger overklasser over underklasser uden overlap', () => {
    const nodes = ['dyr', 'hund', 'kat', 'hvalp', 'ejer'].map((id) => ({
      id,
      width: 120,
      height: 80,
    }));
    const positions = arrangeLayered(nodes, [
      { source: 'hund', target: 'dyr', direction: 'up' },
      { source: 'kat', target: 'dyr', direction: 'up' },
      { source: 'hvalp', target: 'hund', direction: 'up' },
      { source: 'ejer', target: 'hund', direction: 'none' },
    ]);
    const y = (id: string) => positions.get(id)?.y ?? NaN;
    expect(y('dyr')).toBeLessThan(y('hund'));
    expect(y('hund')).toBe(y('kat'));
    expect(y('hvalp')).toBeGreaterThan(y('hund'));
    const rects = nodes.map((n) => ({
      ...(positions.get(n.id) ?? { x: 0, y: 0 }),
      width: 120,
      height: 80,
    }));
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        expect(rectsOverlap(rects[i] as never, rects[j] as never)).toBe(false);
      }
    }
  });

  it('overlever løkker i hierarkiet', () => {
    const positions = arrangeLayered(
      [
        { id: 'a', width: 10, height: 10 },
        { id: 'b', width: 10, height: 10 },
      ],
      [
        { source: 'a', target: 'b', direction: 'up' },
        { source: 'b', target: 'a', direction: 'up' },
      ],
    );
    expect(positions.size).toBe(2);
  });
});

describe('Mermaid-hjælpere', () => {
  it('skriver og læser titler i front matter, også med specialtegn', async () => {
    const { mermaidHeader, readMermaid } = await import('./mermaid');
    expect(mermaidHeader('classDiagram', '')).toEqual(['classDiagram']);
    expect(mermaidHeader('classDiagram', 'Butik')).toEqual([
      '---',
      'title: Butik',
      '---',
      'classDiagram',
    ]);
    for (const title of ['Ordre; #1', 'Login: flow', '"citat"', '- liste', 'Butik']) {
      const text = [...mermaidHeader('classDiagram', title), '  class A'].join('\n');
      expect(readMermaid(text, /^classDiagram/)).toEqual({ title, lines: ['class A'] });
    }
    expect(
      readMermaid('sequenceDiagram\n%% x\n  title: Hej\n  A->>B: x', /^sequenceDiagram/),
    ).toEqual({ title: 'Hej', lines: ['A->>B: x'] });
  });

  it('escaper ; og # som entiteter og tilbage', async () => {
    const { mermaidEscape, mermaidUnescape } = await import('./mermaid');
    expect(mermaidEscape('a; b #1')).toBe('a#59; b #35;1');
    expect(mermaidUnescape(mermaidEscape('a; b #1 #59;'))).toBe('a; b #1 #59;');
  });
});

describe('kopiér og indsæt (frit placerede typer)', () => {
  const doc: DiagramDocument = {
    ...createDocument({ id: 'doc', diagramType: 'uml-test', title: 'T' }),
    nodes: [
      { id: 'n_sys', type: 'sys', text: 'System', data: { x: 0, y: 0 } },
      { id: 'n_a', type: 'uc', text: 'A', data: { x: 40, y: 40, system: 'n_sys' } },
      { id: 'n_b', type: 'uc', text: 'B', data: { x: 200, y: 40, system: 'n_sys' } },
      { id: 'n_c', type: 'uc', text: 'C', data: { x: 400, y: 40 } },
    ],
    edges: [
      { id: 'e_ab', type: 'rel', source: 'n_a', target: 'n_b', data: { label: 'x' } },
      { id: 'e_bc', type: 'rel', source: 'n_b', target: 'n_c', data: {} },
    ],
    styles: { n_a: { color: 'red' } },
  };
  const ctx = (d: DiagramDocument) => ({
    doc: d,
    layout: { nodes: new Map(), edges: new Map(), bounds: { x: 0, y: 0, width: 0, height: 0 } },
    selection: null,
    connectionKind: null,
  });

  it('kopierer noder, kanterne mellem dem og deres stil', () => {
    const fragment = copyElements(doc, ['n_a', 'n_b', 'e_bc']);
    expect(fragment?.nodes.map((n) => n.id)).toEqual(['n_a', 'n_b']);
    expect(fragment?.edges.map((e) => e.id)).toEqual(['e_ab']);
    expect(fragment?.styles).toEqual({ n_a: { color: 'red' } });
    expect(copyElements(doc, ['e_ab'])).toBeNull();
  });

  it('indsætter med nye id’er, forskudt, med referencer til det eksisterende system', () => {
    const fragment = copyElements(doc, ['n_a', 'n_b']);
    if (!fragment) throw new Error('intet udsnit');
    const effect = pasteElements(ctx(doc), fragment, { x: 20, y: 20 });
    if (!effect?.command) throw new Error('ingen indsættelse');
    const next = effect.command.apply(doc).doc;
    const added = next.nodes.slice(4);
    expect(added.map((n) => n.text)).toEqual(['A', 'B']);
    expect(added.every((n) => !['n_a', 'n_b'].includes(n.id))).toBe(true);
    expect(added[0]?.data).toEqual({ x: 64, y: 64, system: 'n_sys' });
    const edge = next.edges.at(-1);
    expect(edge).toMatchObject({
      source: added[0]?.id,
      target: added[1]?.id,
      data: { label: 'x' },
    });
    expect(next.styles[added[0]?.id ?? '']).toEqual({ color: 'red' });
    expect([effect.select, ...(effect.selectAlso ?? [])]).toEqual(added.map((n) => n.id));
  });

  it('kopieres systemet med, peger kopierne på det nye system; manglende referencer fjernes', () => {
    const withSystem = copyElements(doc, ['n_sys', 'n_a']);
    if (!withSystem) throw new Error('intet udsnit');
    const next = pasteElements(ctx(doc), withSystem, { x: 0, y: 200 })?.command?.apply(doc).doc;
    const [sys, a] = next?.nodes.slice(4) ?? [];
    expect(a?.data.system).toBe(sys?.id);

    const empty = { ...doc, nodes: [], edges: [], styles: {} };
    const alone = copyElements(doc, ['n_a']);
    if (!alone) throw new Error('intet udsnit');
    const pasted = pasteElements(ctx(empty), alone, { x: 0, y: 0 })?.command?.apply(empty).doc;
    expect(pasted?.nodes[0]?.data).toEqual({ x: 40, y: 40 });
    // Andre diagramtyper afvises.
    expect(pasteElements(ctx({ ...doc, diagramType: 'andet' }), alone, { x: 0, y: 0 })).toBeNull();
  });
});
