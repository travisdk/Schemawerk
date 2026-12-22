// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramType, SourceFile } from '@schemawerk/core';
import { createErType } from '@schemawerk/diagram-er';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import { clearRouteCache, layoutQuality } from '@schemawerk/diagram-common';
import { ESHOP_ROOT, GIG_ROOT, hasSample, readCSharp, readProjects, SAMPLES } from './sample-files';
import { createCodeImportService } from './service';
import { fixture, nodeWasm } from './test-utils';

/**
 * Layoutkvaliteten efter import (docs/layout-2026-12.md): ingen forbindelse gennem et element,
 * ingen elementer oven i hinanden og ingen tekster, der dækker noget, med begge linjeføringer.
 * Krydsninger og forbindelser oven i hinanden har faste grænser (de nuværende tal).
 * Prøveprojekterne springes over, hvis de mangler.
 */
const service = createCodeImportService(nodeWasm);
const TYPES: Record<string, DiagramType> = { class: createUmlClassType({}), er: createErType({}) };

interface Case {
  readonly name: string;
  readonly files: () => SourceFile[];
  readonly languages: readonly ('csharp' | 'typescript')[];
  /** Højst så mange krydsninger (lige, rette) for klasser og for ER; uden `er` ingen EF-model. */
  readonly crossings: {
    readonly class: readonly [number, number];
    readonly er?: readonly [number, number];
  };
  /** Højst så mange tekster der dækker noget (lige, rette); standard ingen. */
  readonly labels?: readonly [number, number];
  /** Linjer fra samme primærnøgle-række følges ad et stykke (retvinklet, testrunde 4). */
  readonly shared?: readonly [number, number];
}

const CASES: Case[] = [
  {
    name: 'csharp',
    files: () => fixture('csharp'),
    languages: ['csharp'],
    crossings: { class: [0, 0] },
  },
  {
    name: 'efcore',
    files: () => fixture('efcore'),
    languages: ['csharp'],
    // Retvinklede ER-linjer går ud fra rækken i begge ender (testrunde 4): to krydsninger.
    crossings: { class: [0, 0], er: [2, 2] },
    shared: [0, 2],
  },
  {
    name: 'focus-clean',
    files: () => fixture('focus-clean'),
    languages: ['csharp'],
    crossings: { class: [0, 0], er: [0, 0] },
  },
  {
    name: 'focus-cqrs',
    files: () => fixture('focus-cqrs'),
    languages: ['csharp'],
    crossings: { class: [0, 0], er: [0, 0] },
  },
  {
    name: 'focus-plain',
    files: () => fixture('focus-plain'),
    languages: ['csharp'],
    crossings: { class: [0, 0] },
  },
  {
    name: 'typescript',
    files: () => fixture('typescript'),
    languages: ['typescript'],
    crossings: { class: [0, 0] },
  },
  ...(hasSample(GIG_ROOT)
    ? [
        {
          name: 'GigBooking',
          files: () => readProjects(GIG_ROOT),
          languages: ['csharp'] as const,
          crossings: { class: [0, 0], er: [0, 0] } as const,
        },
      ]
    : []),
  ...(hasSample(ESHOP_ROOT)
    ? [
        {
          name: 'eShop Ordering',
          files: () => readCSharp(SAMPLES.Ordering.root, SAMPLES.Ordering.dirs),
          languages: ['csharp'] as const,
          // Order ligger under Buyer, så arven op til Entity må passere laget med
          // Buyer → PaymentMethod: én krydsning, og med rette vinkler krydser den teksten.
          // Retvinklede ER-linjer går ud fra FK-rækken (punkt 1 i testrunde 2); i eShop giver det
          // én krydsning, som er den pris for at linjen går ud ved rækken og ikke øverst i tabellen.
          // Linjerne går nu også ind ved den primærnøgle de peger på (testrunde 4): to krydsninger.
          crossings: { class: [1, 1], er: [2, 2] } as const,
          labels: [0, 1] as const,
          shared: [0, 2] as const,
        },
      ]
    : []),
];

const withRouting = (
  doc: DiagramDocument,
  routing: 'straight' | 'orthogonal',
): DiagramDocument => ({
  ...doc,
  styles: { ...doc.styles, '@document': { routing } },
});

describe('layoutkvalitet efter kodeimport', () => {
  for (const c of CASES)
    for (const target of c.crossings.er ? (['class', 'er'] as const) : (['class'] as const))
      it(`${c.name} som ${target}`, async () => {
        const options = {
          languages: c.languages,
          includePrivate: false,
          target,
          ...(target === 'er' ? { efSource: 'context' as const } : {}),
        };
        const { document } = await service.import(c.files(), options);
        const type = TYPES[target] as DiagramType;
        (['straight', 'orthogonal'] as const).forEach((routing, i) => {
          clearRouteCache();
          const doc = withRouting(document, routing);
          const q = layoutQuality(type.layout(doc));
          expect({ through: q.edgesThroughNodes, nodes: q.nodeOverlaps }).toEqual({
            through: 0,
            nodes: 0,
          });
          expect(q.labelOverlaps).toBeLessThanOrEqual(c.labels?.[i] ?? 0);
          expect(q.overlappingEdges).toBeLessThanOrEqual(c.shared?.[i] ?? 0);
          expect(q.crossings).toBeLessThanOrEqual(c.crossings[target]?.[i] ?? 0);
        });
      });
});
