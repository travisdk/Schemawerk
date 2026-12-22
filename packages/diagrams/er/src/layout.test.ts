// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, JsonValue } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { rectsOverlap } from '@schemawerk/diagram-common';
import { arrangeEr } from './arrange';
import { entityNodeData, layoutErDiagram, relationData } from './layout';
import { shopDoc } from './test-utils';
import { renderErSvg } from './svg';

describe('layout', () => {
  it("entiteter får plads til alle attributter, og relationer får crow's foot-ender", () => {
    const layout = layoutErDiagram(shopDoc());
    const line = layout.nodes.get('l');
    expect(line?.height).toBeGreaterThan(34 + 3 * 22);
    expect(entityNodeData(line ?? never()).attributes).toHaveLength(3);
    const r2 = relationData(layout.edges.get('r2') ?? never());
    expect(r2).toMatchObject({ line: 'solid', sourceEnd: 'one-or-more', targetEnd: 'one' });
    expect(r2.sourceShape.path).not.toBe('');
    expect(relationData(layout.edges.get('r1') ?? never()).line).toBe('dashed');
  });

  it('rette vinkler virker som i de andre typer', () => {
    const doc = { ...shopDoc(), styles: { '@document': { routing: 'orthogonal' } } };
    const g = relationData(layoutErDiagram(doc).edges.get('r1') ?? never());
    expect(g.linePath.split('L').length).toBeGreaterThanOrEqual(2);
  });

  it('Arrangér lægger forælderen over barnet uden overlap', () => {
    const doc = shopDoc();
    const p = arrangeEr(doc);
    expect((p.get('c')?.y ?? 0) < (p.get('o')?.y ?? 0)).toBe(true);
    expect((p.get('o')?.y ?? 0) < (p.get('l')?.y ?? 0)).toBe(true);
    const moved = {
      ...doc,
      nodes: doc.nodes.map((n) => ({ ...n, data: { ...n.data, ...p.get(n.id) } })),
    };
    const rects = [...layoutErDiagram(moved).nodes.values()];
    for (const a of rects)
      for (const b of rects) if (a !== b) expect(rectsOverlap(a, b)).toBe(false);
  });

  it('SVG i lyst og mørkt tema med nøgler og typer', () => {
    const doc = shopDoc();
    for (const theme of ['light', 'dark'] as const) {
      const svg = renderErSvg(doc, layoutErDiagram(doc), { theme });
      expect(svg).toContain('>PK FK<');
      expect(svg).toContain('VARCHAR(255)');
      expect(svg.match(/data-node=/g)).toHaveLength(3);
    }
  });

  it('indekser får egne linjer under attributterne, i diagrammet og i SVG', () => {
    const doc = shopDoc();
    const plain = layoutErDiagram(doc).nodes.get('o');
    const indexes: JsonValue = [
      { columns: ['customer_id', 'id'], unique: true, filter: 'id > 0', name: 'ux' },
      { columns: ['id'] },
    ];
    const withIndexes: DiagramDocument = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === 'o'
          ? {
              ...n,
              data: {
                ...n.data,
                indexes,
              },
            }
          : n,
      ),
    };
    const layout = layoutErDiagram(withIndexes);
    const node = layout.nodes.get('o');
    expect(node?.height).toBe((plain?.height ?? 0) + 2 * 20 + 8);
    expect(entityNodeData(node ?? never()).indexes).toEqual([
      'UQ ux (customer_id, id) WHERE id > 0',
      'IX (id)',
    ]);
    const svg = renderErSvg(withIndexes, layout, { theme: 'light' });
    expect(svg).toContain('UQ ux (customer_id, id) WHERE id &gt; 0');
    expect(svg).toContain('IX (id)');
  });
});

function never(): never {
  throw new Error('mangler');
}
