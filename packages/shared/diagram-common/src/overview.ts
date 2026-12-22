// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EdgeLayout, OverviewEdge } from '@schemawerk/core';
import type { RelationGeometry } from './relations';

/**
 * En UML- eller ER-relation i oversigten: dens egen linjeføring (også med rette vinkler). Ende-figurerne
 * (pile, romber, kragetæer) tegnes med, ellers ses der huller, hvor linjen er afkortet.
 */
export function relationOverview(edge: EdgeLayout): OverviewEdge | null {
  const geometry = edge.data as unknown as RelationGeometry;
  if (!geometry.linePath) return null;
  const { linePath, sourceShape, targetShape } = geometry;
  const path = `${linePath}${sourceShape.path}${targetShape.path}`;
  return { path, ...(geometry.line === 'dashed' ? { dashed: true } : {}) };
}
