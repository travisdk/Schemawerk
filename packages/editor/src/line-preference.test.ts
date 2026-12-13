// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramType } from '@schemawerk/core';
import { withPreferredLines } from './line-preference';

const empty: DiagramDocument = {
  format: 'schemawerk',
  schemaVersion: 4,
  diagramType: 'test',
  metadata: { title: '' },
  nodes: [],
  edges: [],
  styles: {},
} as unknown as DiagramDocument;

/** En type der gemmer linjevalget i dokumentets stilarter, som de frit placerede typer gør. */
const lined = {
  lineStyles: [
    { id: 'straight', label: 'Lige' },
    { id: 'orthogonal', label: 'Rette vinkler' },
  ],
  setLineStyle: (ctx: { doc: DiagramDocument }, id: string) => ({
    command: {
      label: 'Linjeføring',
      apply: (doc: DiagramDocument) => ({
        doc: { ...doc, styles: { ...doc.styles, '@document': { routing: id } } },
        inverse: { label: '', apply: () => ({ doc: ctx.doc, inverse: null as never }) },
      }),
    },
  }),
} as unknown as DiagramType;

describe('linjeføring i nye diagrammer', () => {
  it('automatisk lader dokumentet være', () => {
    expect(withPreferredLines(lined, empty, 'auto')).toBe(empty);
  });

  it('sætter rette vinkler eller lige linjer gennem typens linjevalg', () => {
    for (const lines of ['orthogonal', 'straight'] as const)
      expect(withPreferredLines(lined, empty, lines).styles['@document']).toEqual({
        routing: lines,
      });
  });

  it('ændrer ikke typer uden linjeføring', () => {
    expect(withPreferredLines({} as DiagramType, empty, 'orthogonal')).toBe(empty);
  });
});
