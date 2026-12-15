// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge } from '@schemawerk/core';
import {
  DEFAULT_SOURCE_CARDINALITY,
  DEFAULT_TARGET_CARDINALITY,
  isCardinality,
  type Cardinality,
} from './constants';

export function cardinalitiesOf(edge: DiagramEdge): { source: Cardinality; target: Cardinality } {
  return {
    source: isCardinality(edge.data.sourceCardinality)
      ? edge.data.sourceCardinality
      : DEFAULT_SOURCE_CARDINALITY,
    target: isCardinality(edge.data.targetCardinality)
      ? edge.data.targetCardinality
      : DEFAULT_TARGET_CARDINALITY,
  };
}

/** Den ende der har fremmednøglen: den der er markeret «mange» (ellers startenden). */
export function fkChildEnd(edge: DiagramEdge): 'source' | 'target' {
  const many = (c: Cardinality) => c === 'zero-or-more' || c === 'one-or-more';
  const { source, target } = cardinalitiesOf(edge);
  return many(target) && !many(source) ? 'target' : 'source';
}
