// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge, EdgeLayout } from '@diagrammix/core';
import {
  parallelOffsets,
  routeRelation,
  routeSelfLoop,
  type Outline,
  type RelationLabels,
  type RelationStyle,
} from './relations';

/** Hvordan en kanttype tegnes, og hvilke (evt. faste) tekster den viser. */
export interface EdgeAppearance {
  readonly style: RelationStyle;
  /** Fast tekst der altid vises, fx «include». */
  readonly fixedLabel?: string;
}

const text = (edge: DiagramEdge, key: string) =>
  typeof edge.data[key] === 'string' ? (edge.data[key] as string) : '';

/** Tekster for en kant, ud fra hvad dens relationstype tillader. */
export function labelsOf(edge: DiagramEdge, appearance: EdgeAppearance): RelationLabels {
  const { labels } = appearance.style;
  return {
    label: appearance.fixedLabel ?? (labels === 'none' ? '' : text(edge, 'label')),
    sourceLabel: labels === 'all' ? text(edge, 'sourceLabel') : '',
    targetLabel: labels === 'all' ? text(edge, 'targetLabel') : '',
  };
}

/**
 * Lægger alle kanter: lige linjer klippet til nodernes omrids, side om side
 * når flere går mellem samme par, og løkker når kilde og mål er den samme.
 */
export function routeEdges(
  edges: readonly DiagramEdge[],
  outlines: ReadonlyMap<string, Outline>,
  appearanceOf: (edge: DiagramEdge) => EdgeAppearance | undefined,
): Map<string, EdgeLayout> {
  const routable = edges.filter(
    (e) => outlines.has(e.source) && outlines.has(e.target) && appearanceOf(e),
  );
  const offsets = parallelOffsets(routable);
  const result = new Map<string, EdgeLayout>();
  for (const edge of routable) {
    const appearance = appearanceOf(edge);
    const source = outlines.get(edge.source);
    const target = outlines.get(edge.target);
    if (!appearance || !source || !target) continue;
    const labels = labelsOf(edge, appearance);
    const geometry =
      edge.source === edge.target
        ? routeSelfLoop(source, appearance.style, labels, offsets.get(edge.id) ?? 0)
        : routeRelation(source, target, appearance.style, labels, {
            offset: offsets.get(edge.id) ?? 0,
          });
    result.set(edge.id, {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourcePoint: geometry.sourcePoint,
      targetPoint: geometry.targetPoint,
      data: geometry as unknown as Record<string, unknown>,
    });
  }
  return result;
}
