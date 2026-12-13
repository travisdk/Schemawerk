// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  AUTO_ORTHOGONAL_LIMIT,
  createDocument,
  parseDocument,
  serializeDocument,
  type DiagramDocument,
  type EditorContext,
} from '@schemawerk/core';
import { routingOf } from './route-edges';
import { freeformLineStyles } from './type-kit';

const edge = { id: 'e', type: 'rel', source: 'n0', target: 'n1', data: {} };
const nodes = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `n${i}`, type: 'x', text: '', data: {} }));
const small: DiagramDocument = {
  ...createDocument({ id: 'd', diagramType: 'uml-test', title: 'T' }),
  nodes: nodes(2),
  edges: [edge],
};
const grown = (doc: DiagramDocument) => ({ ...doc, nodes: nodes(AUTO_ORTHOGONAL_LIMIT + 1) });
const shrunk = (doc: DiagramDocument) => ({ ...doc, nodes: nodes(2) });

function choose(doc: DiagramDocument, style: string, selection: string | null = null) {
  const ctx = { doc, selection } as unknown as EditorContext;
  return freeformLineStyles.setLineStyle(ctx, style)?.command?.apply(doc).doc ?? doc;
}

describe('bevidste linjevalg', () => {
  it('uden valg skifter diagrammet ved grænsen og siger til', () => {
    expect(routingOf(small)(edge)).toBe('orthogonal');
    expect(freeformLineStyles.usesLineFallback(small)).toBe(false);
    expect(routingOf(grown(small))(edge)).toBe('straight');
    expect(freeformLineStyles.usesLineFallback(grown(small))).toBe(true);
  });

  it('diagrammets valg holder over og under grænsen, også efter gem', () => {
    for (const style of ['orthogonal', 'straight']) {
      const chosen = choose(small, style);
      for (const doc of [chosen, grown(chosen), shrunk(grown(chosen))]) {
        expect(routingOf(doc)(edge)).toBe(style);
        expect(freeformLineStyles.usesLineFallback(doc)).toBe(false);
      }
      const saved = parseDocument(serializeDocument(grown(chosen)));
      expect(saved.ok && saved.document.styles['@document']).toEqual({ routing: style });
    }
  });

  it('en relations valg gemmes, også når det svarer til det automatiske', () => {
    const chosen = choose(small, 'orthogonal', 'e');
    expect(chosen.styles.e).toEqual({ routing: 'orthogonal' });
    expect(routingOf(grown(chosen))(edge)).toBe('orthogonal');
    const big = choose(grown(small), 'straight', 'e');
    expect(routingOf(shrunk(big))(edge)).toBe('straight');
  });
});
