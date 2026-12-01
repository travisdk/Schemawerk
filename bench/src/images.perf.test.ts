// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  makeAsset,
  parseDocument,
  serializeDocument,
  type DiagramDocument,
} from '@schemawerk/core';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import { measure } from './measure';
import { mindMap } from './synthetic';

/**
 * Ydelse med billeder: et mind map med 200 noder, der hver har sit eget lille billede. Layout, gem og
 * genindlæsning skal blive ved at være hurtige, så billeder ikke gør redigering træg. Grænserne er
 * ca. tre gange de målte tal, så de fanger en regression uden at fejle tilfældigt.
 */
const mindMapType = createMindMapType({});

/** Et 200-noders mind map med ét billede pr. node (hver SVG er unik, så ingen deles). */
function withImages(count: number): DiagramDocument {
  const base = mindMap(count) as unknown as DiagramDocument;
  const assets: Record<string, ReturnType<typeof makeAsset>['asset']> = {};
  const nodes = base.nodes.map((node, i) => {
    const svg = new TextEncoder().encode(
      `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="${i + 1}" height="10"/></svg>`,
    );
    const { id, asset } = makeAsset(svg, 'image/svg+xml', 160, 90);
    assets[id] = asset;
    return { ...node, data: { ...node.data, image: id, imageWidth: 120 } };
  });
  return { ...base, nodes, assets } as DiagramDocument;
}

describe('ydelse med billeder', () => {
  const doc = withImages(200);

  it('200 noder med billeder: layout under 150 ms', () => {
    expect(
      measure(
        () => mindMapType.layout(doc),
        () => doc,
      ).median,
    ).toBeLessThan(150);
  });

  it('200 noder med billeder: gem og genindlæs under 300 ms', () => {
    const saved = serializeDocument(doc);
    expect(
      measure(
        () => serializeDocument(doc),
        () => doc,
      ).median,
    ).toBeLessThan(300);
    expect(
      measure(
        () => parseDocument(saved),
        () => saved,
      ).median,
    ).toBeLessThan(300);
  });
});
