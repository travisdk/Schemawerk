// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createDocument, type EditorContext, type NodeLayout } from '@schemawerk/core';
import { assistDrag } from './drag-assist';

const box = (id: string, x: number, y: number, width = 100, height = 60): NodeLayout =>
  ({ id, x, y, width, height }) as NodeLayout;

function context(...nodes: NodeLayout[]): EditorContext {
  return {
    doc: createDocument({ id: 'd', diagramType: 'x', title: 't' }),
    layout: { nodes: new Map(nodes.map((n) => [n.id, n])), edges: new Map(), bounds: nodes[0] },
    selection: null,
  } as unknown as EditorContext;
}

describe('assistDrag', () => {
  const ctx = context(box('a', 200, 100), box('b', 0, 0));

  it('uden noget at snappe til bruger gitteret', () => {
    const r = assistDrag(ctx, 'b', { x: 13, y: 21 }, { alt: false });
    expect(r.position).toMatchObject({ x: 16, y: 24 });
    expect(r.guides).toEqual([]);
  });

  it('lægger kanter og midter på linje med et andet element og viser hjælpelinjer', () => {
    const r = assistDrag(ctx, 'b', { x: 13, y: 103 }, { alt: false });
    expect(r.position).toMatchObject({ y: 100 });
    expect(r.guides.some((g) => g.axis === 'y' && g.at === 100)).toBe(true);
  });

  it('snapper en lodret midte til et andet elements midte', () => {
    const narrow = context(box('a', 200, 100), box('b', 0, 0, 60));
    const r = assistDrag(narrow, 'b', { x: 223, y: 0 }, { alt: false });
    expect(r.position.x).toBe(220);
    expect(r.guides.some((g) => g.axis === 'x' && g.at === 250)).toBe(true);
  });

  it('Alt slår hjælpelinjer fra, men beholder gitteret', () => {
    const r = assistDrag(ctx, 'b', { x: 253, y: 103 }, { alt: true });
    expect(r.position).toMatchObject({ x: 256, y: 104 });
    expect(r.guides).toEqual([]);
  });

  it('en række der er tæt på den anden ende låses, så linjen bliver vandret', () => {
    const r = assistDrag(ctx, 'b', { x: 0, y: 63 }, { alt: false }, [
      { offset: 40, at: 100, span: [200, 300] },
    ]);
    expect(r.position.y).toBe(60);
    expect(r.guides[0]).toMatchObject({ axis: 'y', at: 100, from: 0, to: 300 });
  });
});
