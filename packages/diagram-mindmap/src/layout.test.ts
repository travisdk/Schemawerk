// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { LayoutResult, NodeLayout } from '@diagrammix/core';
import { addChild, setBranchColor, toggleCollapse } from './commands';
import { BRANCH_PALETTE } from './constants';
import { layoutMindMap, mindMapEdgeData, mindMapNodeData } from './layout';
import { buildTree, childrenOf, descendants } from './tree';
import { docFromOutline, o, randomOutline, rng } from './test-utils';

function overlaps(a: NodeLayout, b: NodeLayout): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function assertNoOverlap(layout: LayoutResult) {
  const nodes = [...layout.nodes.values()];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i] as NodeLayout;
      const b = nodes[j] as NodeLayout;
      if (overlaps(a, b)) throw new Error(`Overlap mellem ${a.id} og ${b.id}`);
    }
  }
}

describe('layout', () => {
  it('placerer roden i centrum', () => {
    const layout = layoutMindMap(docFromOutline(o('Rod')));
    const root = layout.nodes.get('r') as NodeLayout;
    expect(root.x + root.width / 2).toBeCloseTo(0);
    expect(root.y + root.height / 2).toBeCloseTo(0);
    expect(mindMapNodeData(root).variant).toBe('root');
  });

  it('giver aldrig overlappende noder, heller ikke for store tilfældige træer', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const doc = docFromOutline(randomOutline(rng(seed), 4, 6));
      assertNoOverlap(layoutMindMap(doc));
    }
  });

  it('fordeler hovedgrene balanceret til venstre og højre', () => {
    for (const count of [1, 2, 3, 6, 9]) {
      const doc = docFromOutline(o('Rod', ...Array.from({ length: count }, (_, i) => o(`G${i}`))));
      const layout = layoutMindMap(doc);
      const branches = childrenOf(buildTree(doc), 'r').map(
        (id) => layout.nodes.get(id) as NodeLayout,
      );
      const right = branches.filter((b) => b.x > 0).length;
      const left = branches.filter((b) => b.x + b.width < 0).length;
      expect(right + left).toBe(count);
      expect(Math.abs(right - left)).toBeLessThanOrEqual(1);
    }
  });

  it('lader dybere niveauer vokse væk fra roden på begge sider', () => {
    const doc = docFromOutline(o('Rod', o('H', o('H1', o('H11'))), o('V', o('V1', o('V11')))));
    const layout = layoutMindMap(doc);
    const x = (id: string) => (layout.nodes.get(id) as NodeLayout).x;
    const right = (id: string) => x(id) + (layout.nodes.get(id) as NodeLayout).width;
    expect(mindMapNodeData(layout.nodes.get('r.0') as NodeLayout).side).toBe('right');
    expect(mindMapNodeData(layout.nodes.get('r.1') as NodeLayout).side).toBe('left');
    expect(x('r.0.0')).toBeGreaterThan(right('r.0'));
    expect(x('r.0.0.0')).toBeGreaterThan(right('r.0.0'));
    expect(right('r.1.0')).toBeLessThan(x('r.1'));
    expect(right('r.1.0.0')).toBeLessThan(x('r.1.0'));
  });

  it('holder søskende i dokumentets rækkefølge oppefra og ned', () => {
    const doc = docFromOutline(o('Rod', o('A', o('1'), o('2'), o('3'))));
    const layout = layoutMindMap(doc);
    const y = (id: string) => (layout.nodes.get(id) as NodeLayout).y;
    expect(y('r.0.0')).toBeLessThan(y('r.0.1'));
    expect(y('r.0.1')).toBeLessThan(y('r.0.2'));
  });

  it('skjuler foldede undertræer og viser antal skjulte noder', () => {
    let doc = docFromOutline(o('Rod', o('A', o('A1', o('A1a'), o('A1b')), o('A2')), o('B')));
    doc = (toggleCollapse(doc, 'r.0') as NonNullable<ReturnType<typeof toggleCollapse>>).apply(
      doc,
    ).doc;
    const layout = layoutMindMap(doc);
    expect([...layout.nodes.keys()].sort()).toEqual(['r', 'r.0', 'r.1']);
    const a = mindMapNodeData(layout.nodes.get('r.0') as NodeLayout);
    expect(a.collapsed).toBe(true);
    expect(a.hiddenCount).toBe(descendants(buildTree(doc), 'r.0').length);
    expect(a.hiddenCount).toBe(4);
    expect(a.badgeWidth).toBeGreaterThan(0);
    expect([...layout.edges.values()].every((e) => layout.nodes.has(e.target))).toBe(true);
    assertNoOverlap(layout);
  });

  it('giver hver hovedgren sin egen farve, som efterkommere arver', () => {
    const doc = docFromOutline(o('Rod', o('A', o('A1', o('A1a'))), o('B', o('B1')), o('C')));
    const layout = layoutMindMap(doc);
    const color = (id: string) => mindMapNodeData(layout.nodes.get(id) as NodeLayout).color;
    expect(color('r')).toBeNull();
    expect(new Set([color('r.0'), color('r.1'), color('r.2')]).size).toBe(3);
    expect(color('r.0')).toBe(BRANCH_PALETTE[0]?.id);
    expect(color('r.0.0')).toBe(color('r.0'));
    expect(color('r.0.0.0')).toBe(color('r.0'));
    expect(color('r.1.0')).toBe(color('r.1'));
    const edge = layout.edges.get('e:r.0.0.0');
    expect(edge && mindMapEdgeData(edge).color).toBe(color('r.0'));
  });

  it('respekterer ændret grenfarve for noden og dens efterkommere', () => {
    let doc = docFromOutline(o('Rod', o('A', o('A1', o('A1a')), o('A2'))));
    doc = (
      setBranchColor(doc, 'r.0.0', 'rose') as NonNullable<ReturnType<typeof setBranchColor>>
    ).apply(doc).doc;
    const layout = layoutMindMap(doc);
    const color = (id: string) => mindMapNodeData(layout.nodes.get(id) as NodeLayout).color;
    expect(color('r.0.0')).toBe('rose');
    expect(color('r.0.0.0')).toBe('rose');
    expect(color('r.0.1')).toBe(BRANCH_PALETTE[0]?.id);
  });

  it('kanter forbinder forælderens yderside med barnets inderside', () => {
    const doc = docFromOutline(o('Rod', o('H', o('H1')), o('V')));
    const layout = layoutMindMap(doc);
    const e = layout.edges.get('e:r.0.0');
    const parent = layout.nodes.get('r.0') as NodeLayout;
    const child = layout.nodes.get('r.0.0') as NodeLayout;
    expect(e?.sourcePoint.x).toBeCloseTo(parent.x + parent.width);
    expect(e?.targetPoint.x).toBeCloseTo(child.x);
  });

  it('ombryder lange tekster så noden højst bliver omkring maksbredden', () => {
    let doc = docFromOutline(o('Rod'));
    doc = addChild(doc, 'r', { id: 'lang', text: 'ord '.repeat(60) }).command.apply(doc).doc;
    const node = layoutMindMap(doc).nodes.get('lang') as NodeLayout;
    expect(mindMapNodeData(node).lines.length).toBeGreaterThan(3);
    expect(node.width).toBeLessThanOrEqual(260);
  });

  it('bruger en indsat tekstmåler', () => {
    const doc = docFromOutline(o('Rod', o('abc')));
    const wide = layoutMindMap(doc, { measureText: (t) => t.length * 20 });
    const narrow = layoutMindMap(doc, { measureText: (t) => t.length * 5 });
    expect((wide.nodes.get('r.0') as NodeLayout).width).toBeGreaterThan(
      (narrow.nodes.get('r.0') as NodeLayout).width,
    );
  });
});
