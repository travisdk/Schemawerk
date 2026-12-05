// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { exampleDocument } from '@schemawerk/core';
import { sequenceExamples } from './examples';
import { layoutSequenceDiagram } from './layout';
import { sequenceOverview } from './overview';

describe('sekvensdiagrammet i minikortet', () => {
  for (const example of sequenceExamples)
    it(`${example.id}: alle noder og forbindelser tegnes`, () => {
      const layout = layoutSequenceDiagram(exampleDocument(example, 'en'));
      for (const node of layout.nodes.values()) {
        const marks = sequenceOverview.node?.(node);
        if (!marks) continue;
        expect(marks.length).toBeGreaterThan(0);
        for (const mark of marks) expect(mark.path).not.toMatch(/NaN|undefined/);
      }
      expect(layout.edges.size).toBeGreaterThan(0);
      for (const edge of layout.edges.values()) {
        const sketch = sequenceOverview.edge?.(edge);
        expect(sketch?.path).toMatch(/^M/);
        expect(sketch?.path).not.toMatch(/NaN|undefined/);
      }
    });
});
