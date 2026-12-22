// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramExample } from '@schemawerk/core';
import { erExamples } from '@schemawerk/diagram-er';
import { activityExamples } from '@schemawerk/diagram-uml-activity';
import { classExamples } from '@schemawerk/diagram-uml-class';
import { stateExamples } from '@schemawerk/diagram-uml-state';
import { useCaseExamples } from '@schemawerk/diagram-uml-usecase';
import { clearRouteCache, layoutQuality, type LayoutQuality } from '@schemawerk/diagram-common';
import { build, EXAMPLES, types } from './examples';

/**
 * Layoutkvaliteten (docs/layout-2026-12.md) for de indbyggede eksempler med begge linjeføringer
 * og for SVG-referencerne med deres egen: ingen forbindelse gennem et element, ingen elementer
 * oven i hinanden, ingen tekster der dækker noget og ingen forbindelser oven i hinanden.
 * Krydsningerne har faste grænser (tallene efter den nye arrangering).
 */
const CROSSINGS: Record<string, number> = {
  'uml-class:webshop': 2,
  'uml-usecase:library': 1,
  // ER med rette vinkler: linjerne går ud fra rækken i begge ender (testrunde 4).
  'er:webshop': 1,
  'er-orthogonal': 1,
  'er-straight': 1,
  'class-straight': 1,
  'class-orthogonal': 2,
  'class-orthogonal-obstacle': 5,
  'class-grid-straight': 38,
  'class-grid-orthogonal': 52,
  'usecase-straight': 2,
  'state-straight': 1,
  'state-orthogonal': 1,
};

/** Gitter-referencerne (30 klasser i fast gitter) har enkelte forbindelser, der deler et stykke. */
/** To retvinklede ER-linjer fra samme primærnøgle-række følges ad det første stykke (testrunde 4). */
const SHARED: Record<string, number> = {
  'class-grid-straight': 1,
  'class-grid-orthogonal': 8,
  'er:webshop': 1,
};

const withRouting = (
  doc: DiagramDocument,
  routing: 'straight' | 'orthogonal',
): DiagramDocument => ({
  ...doc,
  styles: { ...doc.styles, '@document': { routing } },
});

function quality(doc: DiagramDocument, typeId: string): LayoutQuality {
  const type = types[typeId];
  if (!type) throw new Error(`Ukendt type ${typeId}`);
  clearRouteCache();
  return layoutQuality(type.layout(doc));
}

function expectClean(q: LayoutQuality, name: string) {
  expect({
    through: q.edgesThroughNodes,
    nodes: q.nodeOverlaps,
    labels: q.labelOverlaps,
  }).toEqual({ through: 0, nodes: 0, labels: 0 });
  expect(q.overlappingEdges).toBeLessThanOrEqual(SHARED[name] ?? 0);
  expect(q.crossings).toBeLessThanOrEqual(CROSSINGS[name] ?? 0);
}

const BUILT_IN: readonly DiagramExample[] = [
  ...classExamples,
  ...erExamples,
  ...stateExamples,
  ...activityExamples,
  ...useCaseExamples,
];

describe('layoutkvalitet i de indbyggede eksempler', () => {
  for (const example of BUILT_IN)
    for (const language of ['da', 'en'] as const)
      for (const routing of ['straight', 'orthogonal'] as const)
        it(`${example.id} (${language}, ${routing})`, () => {
          const doc = withRouting(example.content[language] as DiagramDocument, routing);
          const q = quality(doc, example.diagramType);
          expectClean(q, example.id);
        });
});

describe('layoutkvalitet i SVG-referencerne', () => {
  for (const example of EXAMPLES.filter((e) => !['mindmap', 'uml-sequence'].includes(e.type)))
    it(example.name, () => {
      const q = quality(build(example), example.type);
      expectClean(q, example.name);
    });
});
