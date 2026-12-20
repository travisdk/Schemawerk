// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument } from '@schemawerk/core';
import { layoutMindMap } from './layout';
import { renderMindMapSvg } from './svg';
import { docFromOutline, o } from './test-utils';

/** Dokumentet med en ikon- og markørdekoration på det første barn. */
function decorated(): DiagramDocument {
  const doc = docFromOutline(o('Rod', o('Barn')));
  const nodes = doc.nodes.map((n) =>
    n.text === 'Barn'
      ? { ...n, data: { ...n.data, icons: ['lucide:rocket', 'emoji:🍕'], markers: ['priority:3'] } }
      : n,
  );
  return { ...doc, nodes };
}

const ROCKET = '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91"/>';

describe('ikoner og markører i SVG', () => {
  it('tegner Lucide-ikonet som vektor, emojien som tekst og markøren som glyph', () => {
    const doc = decorated();
    const svg = renderMindMapSvg(doc, layoutMindMap(doc), {
      theme: 'light',
      icons: new Map([['lucide:rocket', ROCKET]]),
    });
    expect(svg).toContain(ROCKET);
    expect(svg).toContain('🍕');
    expect(svg).not.toContain('lucide:rocket');
    expect(svg).not.toContain('emoji:');
  });

  it('springer et ukendt ikon over uden at fejle (ingen geometri at tegne)', () => {
    const doc = decorated();
    const svg = renderMindMapSvg(doc, layoutMindMap(doc), { theme: 'dark' });
    expect(svg).toContain('data-node=');
    expect(svg).not.toContain(ROCKET);
    expect(svg).toContain('🍕');
  });
});
