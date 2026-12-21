// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  type Command,
  type DiagramDocument,
  type DiagramFragment,
} from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { setAppearance } from './appearance';
import { copyFreeform, pasteFreeform } from './clipboard';
import { addIcon, addLine, addShape } from './commands';
import { group } from './groups';
import { layoutFreeform } from './layout';
import { anchorOn, lineGeometry, pointAlong } from './line-path';
import { renderFreeformSvg } from './svg';
import { createFreeformType } from './type';

const blank = (): DiagramDocument =>
  createDocument({ id: 'd', diagramType: 'freeform', title: 'Test', now: '2026-01-01T00:00:00Z' });
const run = (doc: DiagramDocument, command: Command | null) => (command as Command).apply(doc).doc;
const svgOf = (doc: DiagramDocument, theme: 'light' | 'dark' = 'light') =>
  renderFreeformSvg(doc, layoutFreeform(doc), {
    theme,
    icons: new Map([['lucide:server', '<rect width="10" height="10"/>']]),
  });

function two(): DiagramDocument {
  let doc = run(blank(), addShape('rectangle', 'A', { x: 0, y: 0 }, 'a').command);
  doc = run(doc, addShape('ellipse', 'B', { x: 320, y: 200 }, 'b').command);
  return doc;
}

describe('linjer', () => {
  const box = { x: 0, y: 0, width: 100, height: 50 };
  const far = { x: 300, y: 0, width: 100, height: 50 };
  const base = {
    source: box,
    target: far,
    via: [],
    sourceEnd: 'none',
    targetEnd: 'arrow',
  } as const;

  it('lige linjer klippes til figurernes kant', () => {
    const g = lineGeometry({ ...base, kind: 'straight' });
    expect(g.keys[0]).toEqual({ x: 100, y: 25 });
    expect(g.keys[1]).toEqual({ x: 300, y: 25 });
  });

  it('retvinklede linjer har kun vandrette og lodrette stykker', () => {
    const g = lineGeometry({ ...base, target: { ...far, y: 200 }, kind: 'orthogonal' });
    const points = g.samples;
    for (const [i, p] of points.slice(1).entries()) {
      const q = points[i] as (typeof points)[number];
      expect(p.x === q.x || p.y === q.y).toBe(true);
    }
  });

  it('buede linjer er en kubisk sti, og knækpunkter går igennem stien', () => {
    const g = lineGeometry({ ...base, kind: 'curved', via: [{ x: 200, y: 160 }] });
    expect(g.path).toMatch(/^M [\d. -]+ C .* C /);
    expect(g.samples.some((p) => Math.hypot(p.x - 200, p.y - 160) < 1)).toBe(true);
  });

  it('ender tegnes efter slaget, og linjen stopper foran pilespidsen', () => {
    for (const [end, fill] of [
      ['arrow', 'stroke'],
      ['open-arrow', 'none'],
      ['diamond', 'stroke'],
      ['open-diamond', 'background'],
      ['circle', 'background'],
    ] as const) {
      const g = lineGeometry({ ...base, kind: 'straight', sourceEnd: 'none', targetEnd: end });
      expect(g.targetShape.fill).toBe(fill);
      expect(g.targetShape.path).not.toBe('');
      expect(g.sourceShape.path).toBe('');
    }
    const arrow = lineGeometry({ ...base, kind: 'straight' });
    expect(arrow.path).toMatch(/^M 100 25 L 287 25$/);
  });

  it('et fast punkt på kanten holdes, og et sidepunkt hopper på midten', () => {
    expect(anchorOn(box, { x: 100, y: 27 })).toEqual({ x: 1, y: 0.5 });
    expect(anchorOn(box, { x: 100, y: 5 })).toEqual({ x: 1, y: 0.1 });
    const g = lineGeometry({ ...base, kind: 'straight', sourceAt: { x: 0.5, y: 0 } });
    expect(g.keys[0]).toEqual({ x: 50, y: 0 });
  });

  it('punktet langs linjen følger andelen af længden', () => {
    expect(
      pointAlong(
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
        0.25,
      ),
    ).toEqual({ x: 25, y: 0 });
  });
});

describe('layout og SVG-eksport', () => {
  it('en linje følger figuren, når den flyttes', () => {
    let doc = two();
    doc = run(doc, addLine(doc, { node: 'a' }, { node: 'b' }, {}, 'l')?.command ?? null);
    const before = layoutFreeform(doc).edges.get('l')?.targetPoint;
    doc = run(doc, addShape('ellipse', 'x', { x: 0, y: 0 }, 'x').command);
    const moved = {
      ...doc,
      nodes: doc.nodes.map((n) => (n.id === 'b' ? { ...n, data: { ...n.data, x: 640 } } : n)),
    };
    const after = layoutFreeform(moved).edges.get('l')?.targetPoint;
    expect(after?.x).toBeGreaterThan((before?.x ?? 0) + 100);
  });

  it('gennemsigtighed, frie farver og stiplede linjer kommer med i SVG-filen', () => {
    let doc = two();
    doc = run(
      doc,
      addLine(
        doc,
        { node: 'a' },
        { node: 'b' },
        { kind: 'curved', dash: 'dashed', targetEnd: 'arrow', sourceEnd: 'diamond' },
        'l',
      )?.command ?? null,
    );
    doc = run(doc, setAppearance(doc, ['a'], { fill: '#336699', opacity: 0.4, strokeWidth: 3 }));
    doc = run(doc, setAppearance(doc, ['l'], { stroke: '#aa0000', strokeWidth: 2, opacity: 0.6 }));
    const svg = svgOf(doc);
    expect(svg).toContain('fill="#336699"');
    expect(svg).toContain('opacity="0.4"');
    expect(svg).toContain('stroke-width="3"');
    expect(svg).toMatch(/stroke="#aa0000"[^>]*stroke-dasharray="8 5"/);
    expect(svg).toContain('opacity="0.6"');
    // Begge ender har en pilespids som egen sti.
    expect(svg.match(/<g data-edge="l"[\s\S]*?<\/g>/)?.[0].match(/<path /g)).toHaveLength(3);
  });

  it('prikkede linjer har runde ender, og farver vælges efter temaet', () => {
    let doc = two();
    doc = run(
      doc,
      addLine(doc, { node: 'a' }, { node: 'b' }, { dash: 'dotted' }, 'l')?.command ?? null,
    );
    doc = run(doc, setAppearance(doc, ['a'], { fill: 'blue' }));
    expect(svgOf(doc)).toContain('stroke-linecap="round"');
    expect(svgOf(doc, 'light')).toContain('#e8f1fa');
    expect(svgOf(doc, 'dark')).toContain('#1d2c3b');
  });

  it('tekst, justering og ikoner skrives, og en tekstboks har hverken ramme eller fyld', () => {
    let doc = run(blank(), addShape('text', 'Hej', { x: 0, y: 0 }, 't').command);
    doc = run(doc, addIcon('lucide:server', { x: 100, y: 0 }, 64, 'i').command);
    doc = run(
      doc,
      setAppearance(doc, ['t'], { align: 'left', bold: true, italic: true, fontSize: 20 }),
    );
    const svg = svgOf(doc);
    expect(svg).toContain('text-anchor="start"');
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('font-style="italic"');
    expect(svg).toContain('font-size="20"');
    expect(svg).toContain('>Hej<');
    expect(svg.match(/<g data-node="t"[\s\S]*?<\/g>/)?.[0]).not.toContain('<path');
    expect(svg).toContain('width="64"');
  });

  it('en tekst på linjen skrives oven på alt', () => {
    let doc = two();
    doc = run(
      doc,
      addLine(doc, { node: 'a' }, { node: 'b' }, { label: 'Flow' }, 'l')?.command ?? null,
    );
    const svg = svgOf(doc);
    expect(svg.lastIndexOf('Flow')).toBeGreaterThan(svg.lastIndexOf('<path'));
  });
});

describe('kopiér og indsæt', () => {
  const type = createFreeformType({}, {});
  const paste = (doc: DiagramDocument, fragment: DiagramFragment) => {
    const ctx = { doc, layout: layoutFreeform(doc), selection: null };
    const effect = pasteFreeform(ctx, fragment, { x: 48, y: 48 });
    return run(doc, effect?.command ?? null);
  };

  it('en indsat gruppe er en ny gruppe, og knækpunkter følger forskydningen', () => {
    let doc = two();
    doc = run(doc, group(doc, ['a', 'b']));
    doc = run(
      doc,
      addLine(doc, { node: 'a' }, { node: 'b' }, { via: [{ x: 100, y: 100 }] }, 'l')?.command ??
        null,
    );
    const fragment = copyFreeform(doc, ['a', 'b']) as DiagramFragment;
    expect(fragment.edges).toHaveLength(1);
    const next = paste(doc, fragment);
    expect(next.nodes).toHaveLength(4);
    const groups = new Set(next.nodes.map((n) => n.data.group));
    expect(groups.size).toBe(2);
    expect(next.edges[1]?.data.via).toEqual([{ x: 148, y: 148 }]);
    expect(type.copy).toBeDefined();
  });

  it('en markeret linje tager sine frie ender med', () => {
    let doc = run(
      blank(),
      addLine(blank(), { at: { x: 0, y: 0 } }, { at: { x: 100, y: 0 } }, {}, 'l')?.command ?? null,
    );
    doc = run(doc, setAppearance(doc, ['l'], { stroke: 'blue' }));
    const fragment = copyFreeform(doc, ['l']) as DiagramFragment;
    expect(fragment.nodes.map((n) => n.type)).toEqual(['freeform.point', 'freeform.point']);
    const next = paste(blank(), fragment);
    expect(next.edges).toHaveLength(1);
    expect(next.nodes).toHaveLength(2);
    expect(next.edges[0]?.data.stroke).toBe('blue');
  });
});

describe('billeder på en figur', () => {
  const asset = { mime: 'image/png', width: 120, height: 60, hash: 'x', data: 'AAAA' };

  it('gør figuren større og kommer med i SVG-filen over teksten', () => {
    const plain = two();
    const doc: DiagramDocument = {
      ...plain,
      assets: { 'img-1': asset } as unknown as NonNullable<DiagramDocument['assets']>,
      nodes: plain.nodes.map((n) =>
        n.id === 'a' ? { ...n, data: { ...n.data, image: 'img-1', imageWidth: 120 } } : n,
      ),
    };
    const before = layoutFreeform(plain).nodes.get('a');
    const after = layoutFreeform(doc).nodes.get('a');
    expect(after?.width).toBeGreaterThanOrEqual(144);
    expect(after?.height).toBeGreaterThan((before?.height ?? 0) + 40);
    const svg = svgOf(doc);
    expect(svg).toContain('<image href="data:image/png;base64,AAAA"');
    expect(svg).toContain('width="120" height="60"');
  });
});
