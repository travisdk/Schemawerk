// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument } from '@schemawerk/core';
import { toggleCollapse } from './commands';
import { layoutMindMap } from './layout';
import { renderMindMapSvg } from './svg';
import { validateMindMap } from './validate';
import { docFromOutline, o } from './test-utils';

const base = () => docFromOutline(o('Rod', o('A', o('A1')), o('B')));

describe('validering af mind maps', () => {
  it('godkender et korrekt træ', () => {
    expect(validateMindMap(base())).toEqual([]);
  });

  it('kræver præcis én rod', () => {
    const doc = base();
    const noRoot: DiagramDocument = {
      ...doc,
      nodes: doc.nodes.map((n) => ({ ...n, type: 'mindmap.topic' })),
    };
    expect(validateMindMap(noRoot).some((i) => /exactly one root/.test(i.message))).toBe(true);
  });

  it('opdager noder uden forælder, flere forældre og løkker', () => {
    const doc = base();
    const orphan: DiagramDocument = { ...doc, edges: doc.edges.filter((e) => e.target !== 'r.1') };
    expect(validateMindMap(orphan).some((i) => /exactly one parent/.test(i.message))).toBe(true);

    const twoParents: DiagramDocument = {
      ...doc,
      edges: [
        ...doc.edges,
        { id: 'x', type: 'mindmap.branch', source: 'r.1', target: 'r.0.0', data: {} },
      ],
    };
    expect(validateMindMap(twoParents).length).toBeGreaterThan(0);

    const cycle: DiagramDocument = {
      ...doc,
      edges: doc.edges.map((e) => (e.target === 'r.0' ? { ...e, source: 'r.0.0' } : e)),
    };
    expect(validateMindMap(cycle).some((i) => /loop/.test(i.message))).toBe(true);
  });

  it('afviser ugyldige data, typer og farver', () => {
    const doc = base();
    const bad: DiagramDocument = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === 'r.0' ? { ...n, type: 'x', data: { side: 'top', collapsed: 'ja' } } : n,
      ),
      styles: { 'r.1': { color: 'neon' } },
    };
    const paths = validateMindMap(bad).map((i) => i.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        'nodes[1].type',
        'nodes[1].data.side',
        'nodes[1].data.collapsed',
        'styles.r.1.color',
      ]),
    );
  });
});

describe('SVG-eksport', () => {
  it('indeholder alle synlige noder, kanter og escaped tekst', () => {
    const doc = docFromOutline(o('Rod & <ting>', o('A', o('A1')), o('B')));
    const svg = renderMindMapSvg(doc, layoutMindMap(doc), { theme: 'light' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
    expect(svg).toContain('Rod &amp; &lt;ting&gt;');
    expect(svg.match(/<path /g)).toHaveLength(3);
    expect(svg.match(/data-node=/g)).toHaveLength(4);
  });

  it('viser foldet gren som en «+N»-mærkat uden fyld i temaets dæmpede farve', () => {
    let doc = base();
    doc = (toggleCollapse(doc, 'r.0') as NonNullable<ReturnType<typeof toggleCollapse>>).apply(
      doc,
    ).doc;
    const dark = renderMindMapSvg(doc, layoutMindMap(doc), { theme: 'dark' });
    expect(dark).not.toContain('<circle');
    expect(dark).toMatch(/<rect [^>]*rx="9" fill="none" stroke="#9a9ea7"/);
    expect(dark).toMatch(/>\+1<\/text>/);
    expect(dark).toContain('#16181c');
  });
});
