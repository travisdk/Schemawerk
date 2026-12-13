// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramType, LayoutResult } from '@schemawerk/core';

/**
 * Linjeføring i nye diagrammer (Indstillinger). "auto" lader diagrammet selv vælge: rette
 * vinkler, når det er lille, ellers lige linjer. De to andre gemmes som diagrammets eget valg.
 */
export const LINE_PREFERENCES = ['auto', 'orthogonal', 'straight'] as const;
export type LinePreference = (typeof LINE_PREFERENCES)[number];

const NO_LAYOUT: LayoutResult = {
  nodes: new Map(),
  edges: new Map(),
  bounds: { x: 0, y: 0, width: 0, height: 0 },
};

/**
 * Et nyt eller importeret dokument med den foretrukne linjeføring, sat gennem typens eget
 * linjevalg. Typer uden linjeføring (mind map, sekvens) og "auto" giver dokumentet uændret.
 */
export function withPreferredLines(
  type: DiagramType,
  doc: DiagramDocument,
  preference: LinePreference,
): DiagramDocument {
  if (preference === 'auto' || !type.setLineStyle) return doc;
  if (!type.lineStyles?.some((style) => style.id === preference)) return doc;
  const effect = type.setLineStyle({ doc, layout: NO_LAYOUT, selection: null }, preference);
  return effect?.command ? effect.command.apply(doc).doc : doc;
}
