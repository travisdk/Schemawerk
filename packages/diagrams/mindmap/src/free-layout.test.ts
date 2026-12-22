// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument, EditorContext, NodeLayout } from '@schemawerk/core';
import { canvasDrop } from './drop';
import { addFreeTopic, detachToFree, setBranchSide } from './free';
import { layoutMindMap, mindMapEdgeData, mindMapNodeData } from './layout';
import { setMapLayout } from './map-layout';
import { moveSubtree } from './commands';
import { navigateMap as navigate } from './navigation';
import { docFromOutline, o } from './test-utils';
import { validateMindMap } from './validate';
import { createMindMapType } from './type';

const base = () => docFromOutline(o('Rod', o('A', o('A1'), o('A2')), o('B'), o('C', o('C1'))));
const apply = (
  doc: DiagramDocument,
  command: { apply(d: DiagramDocument): { doc: DiagramDocument } } | null,
) => {
  expect(command).not.toBeNull();
  return (command as NonNullable<typeof command>).apply(doc).doc;
};
const ctxOf = (doc: DiagramDocument, selection: string | null = null): EditorContext => ({
  doc,
  layout: layoutMindMap(doc),
  selection,
});
const box = (doc: DiagramDocument, id: string): NodeLayout =>
  layoutMindMap(doc).nodes.get(id) as NodeLayout;

describe('layoutvalg', () => {
  it('kun til højre lægger alle grene til højre for roden', () => {
    const doc = apply(base(), setMapLayout(base(), 'right'));
    const layout = layoutMindMap(doc);
    const root = layout.nodes.get('r') as NodeLayout;
    for (const id of ['r.0', 'r.1', 'r.2', 'r.0.0']) {
      expect((layout.nodes.get(id) as NodeLayout).x).toBeGreaterThan(root.x + root.width);
    }
  });

  it('organisationsdiagrammet lægger børn under forælderen og laver lodrette linjer', () => {
    const doc = apply(base(), setMapLayout(base(), 'org'));
    const layout = layoutMindMap(doc);
    const root = layout.nodes.get('r') as NodeLayout;
    const a = layout.nodes.get('r.0') as NodeLayout;
    const a1 = layout.nodes.get('r.0.0') as NodeLayout;
    expect(a.y).toBeGreaterThan(root.y + root.height);
    expect(a1.y).toBeGreaterThan(a.y + a.height);
    const edge = layout.edges.get('e:r.0') as NonNullable<ReturnType<typeof layout.edges.get>>;
    expect(mindMapEdgeData(edge).vertical).toBe(true);
    expect(edge.sourcePoint.y).toBeCloseTo(root.y + root.height);
    expect(edge.targetPoint.y).toBeCloseTo(a.y);
  });

  it('valget gemmes i rodens data og nulstilles med balanceret', () => {
    const doc = apply(base(), setMapLayout(base(), 'org'));
    expect(doc.nodes.find((n) => n.id === 'r')?.data.layout).toBe('org');
    const back = apply(doc, setMapLayout(doc, 'balanced'));
    expect(back.nodes.find((n) => n.id === 'r')?.data).not.toHaveProperty('layout');
    expect(setMapLayout(back, 'balanced')).toBeNull();
  });

  it('piletasterne følger retningen i organisationsdiagrammet', () => {
    const doc = apply(base(), setMapLayout(base(), 'org'));
    expect(navigate(ctxOf(doc, 'r'), 'down')).toBe('r.1');
    expect(navigate(ctxOf(doc, 'r.0'), 'down')).toBe('r.0.0');
    expect(navigate(ctxOf(doc, 'r.0.0'), 'up')).toBe('r.0');
    expect(navigate(ctxOf(doc, 'r.0'), 'right')).toBe('r.1');
    expect(navigate(ctxOf(doc, 'r.1'), 'left')).toBe('r.0');
  });
});

describe('frie emner', () => {
  const withFree = () => {
    const { command, nodeId } = addFreeTopic({ x: 500, y: 300 }, 'Løs', 'f');
    return { doc: apply(base(), command), nodeId };
  };

  it('ligger på sin plads og er gyldige uden forælder', () => {
    const { doc } = withFree();
    expect(validateMindMap(doc)).toEqual([]);
    const f = box(doc, 'f');
    expect([f.x, f.y]).toEqual([500, 300]);
    expect(mindMapNodeData(f).variant).toBe('branch');
  });

  it('tager undertræet med og er med i layoutets udstrækning', () => {
    const { doc } = withFree();
    const attached = apply(doc, moveSubtree(doc, 'r.0', 'f'));
    expect(box(attached, 'r.0').x).toBeGreaterThan(box(attached, 'f').x);
    expect(layoutMindMap(attached).bounds.x + layoutMindMap(attached).bounds.width).toBeGreaterThan(
      500,
    );
  });

  it('kan slippes på et emne og bliver da en del af træet', () => {
    const { doc } = withFree();
    const joined = apply(doc, moveSubtree(doc, 'f', 'r.1'));
    const f = joined.nodes.find((n) => n.id === 'f');
    expect(f?.data).not.toHaveProperty('free');
    expect(f?.data).not.toHaveProperty('x');
    expect(joined.edges.some((e) => e.source === 'r.1' && e.target === 'f')).toBe(true);
    expect(validateMindMap(joined)).toEqual([]);
  });

  it('et emne kan tages ud af træet og lægges frit med sit undertræ', () => {
    const doc = apply(base(), detachToFree(base(), 'r.0', { x: 600, y: -200 }));
    expect(doc.edges.some((e) => e.target === 'r.0')).toBe(false);
    expect([box(doc, 'r.0').x, box(doc, 'r.0').y]).toEqual([600, -200]);
    expect(box(doc, 'r.0.0').x).toBeGreaterThan(600);
    expect(validateMindMap(doc)).toEqual([]);
  });

  it('afviser et frit emne uden plads', () => {
    const doc = base();
    const bad = {
      ...doc,
      nodes: [...doc.nodes, { id: 'x', type: 'mindmap.topic', text: 'x', data: { free: true } }],
    };
    expect(validateMindMap(bad).length).toBeGreaterThan(0);
  });
});

describe('slip på tomt lærred', () => {
  it('en hovedgren slippet på den anden side af roden skifter side', () => {
    const doc = base();
    const ctx = ctxOf(doc, 'r.1');
    const root = box(doc, 'r');
    const b = box(doc, 'r.1');
    const side = mindMapNodeData(b).side;
    const target = side === 'right' ? root.x - b.width - 80 : root.x + root.width + 80;
    const effect = canvasDrop(ctx, 'r.1', { x: target, y: b.y });
    const moved = apply(doc, effect?.command ?? null);
    expect(mindMapNodeData(box(moved, 'r.1')).side).toBe(side === 'right' ? 'left' : 'right');
  });

  it('en hovedgren slippet langt væk bliver frit', () => {
    const doc = base();
    const effect = canvasDrop(ctxOf(doc, 'r.1'), 'r.1', { x: 2000, y: 1500 });
    const moved = apply(doc, effect?.command ?? null);
    expect(moved.nodes.find((n) => n.id === 'r.1')?.data.free).toBe(true);
  });

  it('et lille træk af et dybere emne ændrer ikke noget', () => {
    const doc = base();
    const b = box(doc, 'r.0.0');
    expect(canvasDrop(ctxOf(doc, 'r.0.0'), 'r.0.0', { x: b.x + 10, y: b.y + 10 })).toBeNull();
  });

  it('en hovedgrens side kan sættes direkte', () => {
    const doc = apply(base(), setBranchSide(base(), 'r.0', 'left'));
    expect(mindMapNodeData(box(doc, 'r.0')).side).toBe('left');
  });
});

describe('formater uden frie emner', () => {
  it('advarer om frie emner ved eksport, men ikke uden dem', () => {
    const type = createMindMapType({});
    const doc = apply(base(), addFreeTopic({ x: 0, y: 0 }, 'Løs', 'f').command);
    for (const exporter of type.textExports ?? []) {
      expect(exporter.exportWarnings?.(doc).join(' ')).toMatch(/1 (free topics|frie emner)/);
      expect(exporter.exportWarnings?.(base()).join(' ') ?? '').not.toMatch(
        /free topics|frie emner/,
      );
    }
  });
});
