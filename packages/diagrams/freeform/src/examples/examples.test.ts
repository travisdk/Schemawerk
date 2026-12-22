// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { serializeDocument, setLocale, type DiagramDocument } from '@schemawerk/core';
import { rectsOverlap } from '@schemawerk/diagram-common';
import { layoutFreeform } from '../layout';
import { createFreeformType } from '../type';
import { buildNetwork, buildProcess } from './build';
import { NETWORK, PROCESS } from './texts';

/**
 * Eksemplernes .swerk-indhold genereres med koden i build.ts. Ændres koden, opdateres filerne med
 * `pnpm vitest run packages/diagrams/freeform/src/examples -u`.
 */
const BUILDERS: Record<string, (locale: 'en' | 'da') => DiagramDocument> = {
  network: (locale) => buildNetwork(NETWORK[locale]),
  process: (locale) => buildProcess(PROCESS[locale]),
};

describe('Frit diagram: eksempler', () => {
  for (const [id, build] of Object.entries(BUILDERS))
    for (const locale of ['en', 'da'] as const) {
      it(`${id} (${locale}) er genereret af koden og har intet af det slags, der ligger oven på hinanden`, async () => {
        setLocale(locale);
        try {
          const doc = build(locale);
          expect(createFreeformType({}, {}).validate(doc)).toEqual([]);
          await expect(serializeDocument(doc)).toMatchFileSnapshot(`./${id}.${locale}.json`);
          const layout = layoutFreeform(doc);
          const boxes = [...layout.nodes.values()].filter((n) => n.data.kind !== 'point');
          // Ingen figurer eller ikoner overlapper (tekstbokse tæller også).
          for (const [i, a] of boxes.entries())
            for (const b of boxes.slice(i + 1))
              expect(rectsOverlap(a, b), `${a.id} og ${b.id}`).toBe(false);
          expect(layout.edges.size).toBeGreaterThan(0);
        } finally {
          setLocale('en');
        }
      });
    }
});
