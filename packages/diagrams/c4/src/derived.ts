// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Afledte relationer (som i Structurizr): en relation mellem elementer længere nede vises på et
// højere niveau mellem de synlige forfædre. De gemmes aldrig; de regnes ud fra dokumentet.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { ARROW, BOTH, DERIVED, LINE } from './constants';
import { t } from './messages';
import { byIdOf, edgesAt, isElement, ownerOf, visibleAt } from './model';
import { composeLabel, descriptionPart, textOf } from './text';

/** Så lang må en samlet beskrivelse være, før den erstattes af et antal. */
export const DERIVED_LABEL_LIMIT = 60;

export const isDerivedId = (id: string) => id.startsWith('derived:');

const derivedId = (source: string, target: string) => `derived:${source}:${target}`;

/** Elementet selv, hvis det vises, ellers den nærmeste forfader der gør. */
function lift(
  byId: ReadonlyMap<string, DiagramNode>,
  shown: ReadonlySet<string>,
  id: string,
): string | null {
  let node = byId.get(id);
  for (let depth = 0; node && depth < 10; depth++) {
    if (!isElement(node)) return null;
    if (shown.has(node.id)) return node.id;
    node = byId.get(ownerOf(node) ?? '');
  }
  return null;
}

/** De rigtige relationer pr. synligt par; direkte relationer mellem parret udelukker de afledte. */
function groups(doc: DiagramDocument, scope: string | null): Map<string, DiagramEdge[]> {
  const byId = byIdOf(doc);
  const shown = visibleAt(doc, scope);
  const pair = (a: string, b: string) => [a, b].sort().join(' ');
  const direct = new Set(edgesAt(doc, scope).map((e) => pair(e.source, e.target)));
  const result = new Map<string, DiagramEdge[]>();
  for (const edge of doc.edges) {
    const source = lift(byId, shown, edge.source);
    const target = lift(byId, shown, edge.target);
    if (!source || !target || source === target) continue;
    if (source === edge.source && target === edge.target) continue;
    if (direct.has(pair(source, target))) continue;
    const key = derivedId(source, target);
    result.set(key, [...(result.get(key) ?? []), edge]);
  }
  return result;
}

/** Én beskrivelse, flere adskilt med semikolon, eller et antal, når det bliver for langt. */
function mergedDescription(edges: readonly DiagramEdge[]): string {
  const texts = [...new Set(edges.map(descriptionPart).filter(Boolean))];
  const joined = texts.join('; ');
  return texts.length > 1 && joined.length > DERIVED_LABEL_LIMIT
    ? t('derived.count', { count: edges.length })
    : joined;
}

/** Teknologien, kun hvis alle relationer har den samme. */
function mergedTechnology(edges: readonly DiagramEdge[]): string {
  const values = new Set(edges.map((e) => textOf(e, 'technology')));
  return values.size === 1 ? ([...values][0] ?? '') : '';
}

function mergedKind(edges: readonly DiagramEdge[]): string {
  if (edges.every((e) => e.type === BOTH)) return BOTH;
  return edges.every((e) => e.type === LINE) ? LINE : ARROW;
}

function derivedEdge(id: string, edges: readonly DiagramEdge[]): DiagramEdge {
  const [, source = '', target = ''] = id.split(':');
  const technology = mergedTechnology(edges);
  const label = composeLabel(mergedDescription(edges), technology);
  return {
    id,
    type: mergedKind(edges),
    source,
    target,
    data: {
      ...(label ? { label } : {}),
      ...(technology ? { technology } : {}),
      [DERIVED]: true,
      sources: edges.map((e) => e.id),
    },
  };
}

export const derivedAt = (doc: DiagramDocument, scope: string | null): DiagramEdge[] =>
  [...groups(doc, scope)].map(([id, edges]) => derivedEdge(id, edges));

/** Alt der tegnes mellem elementerne på niveauet: de direkte relationer og de afledte. */
export const relationsAt = (doc: DiagramDocument, scope: string | null): DiagramEdge[] => [
  ...edgesAt(doc, scope),
  ...derivedAt(doc, scope),
];

export const isDerived = (edge: DiagramEdge) => edge.data[DERIVED] === true;

/** Niveauet som et dokument for sig: det der vises, med de afledte relationer som kanter. */
export function levelDocument(doc: DiagramDocument, scope: string | null): DiagramDocument {
  const shown = visibleAt(doc, scope);
  return {
    ...doc,
    nodes: doc.nodes.filter((n) => shown.has(n.id)),
    edges: relationsAt(doc, scope),
  };
}
