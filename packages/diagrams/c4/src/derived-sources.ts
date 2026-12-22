// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Hvor en afledt relation kommer fra: de rigtige relationer og niveauet, hvor hver af dem ligger.
import type { DiagramDocument, DiagramEdge } from '@schemawerk/core';
import { derivedAt } from './derived';
import { c4Levels } from './levels';
import { byIdOf, ownerOf, visibleAt } from './model';
import { textOf } from './text';

export interface DerivedSource {
  readonly id: string;
  /** «Gæst → Webbooking: Booker værelser via». */
  readonly text: string;
  readonly scope: string | null;
  /** Niveauets sti, fx «Systemkontekst › Bookingsystem». */
  readonly level: string;
}

/** Det dybeste af endernes niveauer, hvor relationen kan ses direkte. */
export function homeScope(doc: DiagramDocument, edge: DiagramEdge): string | null {
  const byId = byIdOf(doc);
  const owners = [edge.source, edge.target].map((id) => ownerOf(byId.get(id)));
  const depth = (scope: string | null) => (scope ? c4Levels.path(doc, scope).length : 0);
  const candidates = [...owners, null].sort((a, b) => depth(b) - depth(a));
  const direct = candidates.find((scope) => {
    const shown = visibleAt(doc, scope);
    return shown.has(edge.source) && shown.has(edge.target);
  });
  return direct === undefined ? (candidates[0] ?? null) : direct;
}

export const levelName = (doc: DiagramDocument, scope: string | null) =>
  c4Levels
    .path(doc, scope)
    .map((step) => step.label)
    .join(' › ');

/** Kilderne til en afledt relation på det viste niveau; tom, hvis den ikke findes der. */
export function derivedSources(
  doc: DiagramDocument,
  scope: string | null,
  id: string,
): DerivedSource[] {
  const sources = derivedAt(doc, scope).find((e) => e.id === id)?.data.sources;
  const byId = byIdOf(doc);
  return doc.edges
    .filter((e) => Array.isArray(sources) && sources.includes(e.id))
    .map((edge) => {
      const names = `${byId.get(edge.source)?.text ?? ''} → ${byId.get(edge.target)?.text ?? ''}`;
      const label = textOf(edge, 'label');
      const home = homeScope(doc, edge);
      return {
        id: edge.id,
        text: label ? `${names}: ${label}` : names,
        scope: home,
        level: levelName(doc, home),
      };
    });
}
