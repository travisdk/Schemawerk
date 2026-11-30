// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { build, EXAMPLES, types } from './examples';

/**
 * SVG-eksport af repræsentative eksempler for alle seks diagramtyper,
 * sammenlignet med gemte referencer i __svg__/. Referencerne er lavet før
 * ydelsesarbejdet i fase 2; en ændring her betyder, at tegningen (fx
 * linjeføringen) har flyttet sig, og skal begrundes.
 *
 * 30.11.2026: referencerne er opdateret, fordi skriften blev skiftet fra Inter til
 * platformens systemskrift; kun font-family-attributten ændrede sig.
 *
 * Opdatér bevidst med `pnpm vitest run apps/web/src/references/svg-references.test.ts -u`.
 */
describe('SVG-referencer', () => {
  for (const example of EXAMPLES) {
    it(example.name, async () => {
      const type = types[example.type];
      if (!type?.renderSvg) throw new Error('Typen kan ikke eksportere SVG');
      const doc = build(example);
      const svg = type.renderSvg(doc, type.layout(doc), { theme: 'light' });
      await expect(svg).toMatchFileSnapshot(`./__svg__/${example.name}.svg`);
    });
  }
});
