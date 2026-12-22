// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { layoutSequenceDiagram, messageGeometry, SEQ_STYLE } from './layout';
import { fromPlantUmlSequence } from './plantuml';

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler');
  return value;
}

describe('pile ind på stakkede aktiveringsbjælker', () => {
  it('en pil ind til en livslinje med flere bjælker ender på den yderste bjælkes kant', () => {
    const doc = fromPlantUmlSequence(
      [
        '@startuml',
        'participant "A" as A',
        'participant "B" as B',
        'participant "C" as C',
        'A -> B : a',
        'C -> B : b',
        'A -> B : c',
        '@enduml',
      ].join('\n'),
    );
    const layout = layoutSequenceDiagram(doc);
    const b = must(layout.nodes.get(must(doc.nodes.find((n) => n.text === 'B')).id));
    const center = b.x + b.width / 2;
    const row = doc.edges.find((e) => e.data.label === 'c');
    const geometry = messageGeometry(must(layout.edges.get(must(row).id)));
    // Bjælkerne på B ligger i stak (den inderste er forskudt). Pilen skal ende på den yderste bjælkes venstre kant,
    // så spidsen ligger uden for bjælken og kan ses.
    expect(geometry.targetPoint.x).toBeCloseTo(center - SEQ_STYLE.barWidth / 2);
  });
});
