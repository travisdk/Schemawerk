// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { relationData, layoutStateDiagram } from './layout';
import { fromPlantUmlState } from './plantuml';

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler');
  return value;
}

/** A ligger under B, og B er nabo ovenfor: løkken på A skal ud af bunden, der er fri. */
function doc(): DiagramDocument {
  const base = fromPlantUmlState(
    '@startuml\nstate "Start" as A\nstate "Slut" as B\nB --> A : ned\nA --> A : skift\n@enduml',
  );
  const place = (n: DiagramNode): DiagramNode =>
    n.text === 'Start'
      ? { ...n, data: { ...n.data, x: 300, y: 300 } }
      : n.text === 'Slut'
        ? { ...n, data: { ...n.data, x: 300, y: 80 } }
        : n;
  return { ...base, nodes: base.nodes.map(place) };
}

describe('løkker i tilstandsdiagrammet', () => {
  it('ligger på en fri side af tilstanden og er stor nok til at høre til sin pil', () => {
    const d = doc();
    const layout = layoutStateDiagram(d);
    const start = must(d.nodes.find((n) => n.text === 'Start'));
    const loop = must(d.edges.find((e) => e.source === start.id && e.target === start.id));
    const g = relationData(must(layout.edges.get(loop.id)));
    const node = must(layout.nodes.get(start.id));
    // Naboen ligger ovenfor, så løkken går ud af bunden, ikke af toppen.
    const bottom = node.y + node.height;
    expect(g.sourcePoint.y).toBeGreaterThanOrEqual(bottom - 1);
    expect(g.labelPoint.y).toBeGreaterThan(bottom + 30);
  });
});
