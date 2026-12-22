// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { type DiagramDocument } from '@schemawerk/core';
import { moveNodes, rectsOverlap } from '@schemawerk/diagram-common';
import { arrangeArchitecture } from '../arrange';
import { ancestorsOf } from '../model';
import { elementRects, zoneRects } from '../zones';
import { fromMermaidArchitecture } from '../mermaid-import';
import { toMermaidArchitecture } from '../mermaid';
import { buildArchitectureExample } from './build';
import { ARCHITECTURE_EXAMPLES } from './sources';

/** Elementer, der overlapper en zone, de ikke er medlem af (en zone er ikke medlem af sig selv). */
function clashes(doc: DiagramDocument): string[] {
  const zones = zoneRects(doc);
  const bad: string[] = [];
  for (const [id, rect] of elementRects(doc)) {
    if (zones.has(id)) continue;
    const own = ancestorsOf(doc, id);
    for (const [zone, zoneRect] of zones)
      if (!own.includes(zone) && rectsOverlap(rect, zoneRect)) bad.push(`${id} i ${zone}`);
  }
  return bad;
}

describe('zoner: ikke-medlemmer overlapper ikke', () => {
  for (const example of ARCHITECTURE_EXAMPLES)
    for (const locale of ['da', 'en']) {
      it(`${example.id} (${locale}): som bygget, efter Arrangér og efter Mermaid-import`, () => {
        const built = buildArchitectureExample(example, locale);
        expect(clashes(built)).toEqual([]);
        const moved = moveNodes(built, arrangeArchitecture(built));
        expect(clashes(moved ? moved.apply(built).doc : built)).toEqual([]);
        const imported = fromMermaidArchitecture(toMermaidArchitecture(built));
        expect(clashes(imported.document)).toEqual([]);
      });
    }
});
