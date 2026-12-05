// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EdgeLayout, Rect } from '@schemawerk/core';
import { crosses, overlapArea } from './label-grid';
import { endBoxes, labelBoxes, linePoints } from './label-placement';
import type { RelationGeometry } from './relations';

const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

/** Alt det en placeret relationstekst dækker (til tests); tom liste når alle står frit. */
export function labelProblems(
  edges: Iterable<EdgeLayout>,
  shapes: Iterable<Rect & { id?: string }>,
): string[] {
  const list = [...edges];
  const labels = labelBoxes(list);
  const solid = [...shapes];
  const problems: string[] = [];
  labels.forEach((label, i) => {
    const name = `${label.edge} ${label.field}`;
    for (const s of solid)
      if (overlapArea(label.box, s) > 0 && !contains(s, label.box))
        problems.push(`${name} dækker element ${s.id ?? ''}`);
    for (const other of labels.slice(i + 1))
      if (overlapArea(label.box, other.box) > 0)
        problems.push(`${name} dækker teksten ${other.edge} ${other.field}`);
    for (const edge of list) {
      const g = edge.data as unknown as RelationGeometry;
      const points = linePoints(g);
      if (points.slice(1).some((b, k) => crosses({ a: points[k] ?? b, b }, label.box)))
        problems.push(`${name} dækker linjen ${edge.id}`);
      if (endBoxes(g).some((box) => overlapArea(label.box, box) > 0))
        problems.push(`${name} dækker en ende på ${edge.id}`);
    }
  });
  return problems;
}
