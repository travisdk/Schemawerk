// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { exampleDocument } from '@schemawerk/core';
import { activityExamples } from './examples';
import { layoutActivityDiagram } from './layout';
import { activityOverview } from './overview';

describe('aktivitetsdiagrammet i minikortet', () => {
  for (const example of activityExamples)
    it(`${example.id}: alle noder og forbindelser tegnes`, () => {
      const layout = layoutActivityDiagram(exampleDocument(example, 'en'));
      for (const node of layout.nodes.values()) {
        const marks = activityOverview.node?.(node);
        if (!marks) continue;
        expect(marks.length).toBeGreaterThan(0);
        for (const mark of marks) expect(mark.path).not.toMatch(/NaN|undefined/);
      }
      expect(layout.edges.size).toBeGreaterThan(0);
      for (const edge of layout.edges.values()) {
        const sketch = activityOverview.edge?.(edge);
        expect(sketch?.path).toMatch(/^M/);
        expect(sketch?.path).not.toMatch(/NaN|undefined/);
      }
    });
});
