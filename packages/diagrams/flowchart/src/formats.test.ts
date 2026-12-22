// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { importResult, type DiagramDocument, type TextImport } from '@schemawerk/core';
import { laneOf } from '@schemawerk/diagram-common';
import { directionOf, isFlow, isLane, isShape, roleOf, shapeOf } from './model';
import { createFlowchartType } from './type';

const type = createFlowchartType({}, {});
const importer = (id: string): TextImport => {
  const found = type.textImports?.find((i) => i.id === id);
  if (!found) throw new Error(id);
  return found;
};
const read = (id: string, text: string) => importResult(importer(id).import(text));
const write = (id: 'mermaid' | 'plantuml', doc: DiagramDocument) => {
  const found = type.textExports?.find((e) => e.id === id);
  if (!found) throw new Error(id);
  return { text: found.export(doc), warnings: found.exportWarnings?.(doc) ?? [] };
};

/** Et forløb uden id'er og positioner: figurer, roller, baner, pile og retning. */
function structure(doc: DiagramDocument) {
  const names = new Map(doc.nodes.map((n) => [n.id, n.text]));
  const lane = (id: string | null) => (id ? (names.get(id) ?? null) : null);
  return {
    direction: directionOf(doc),
    lanes: doc.nodes.filter(isLane).map((n) => n.text),
    shapes: doc.nodes
      .filter(isShape)
      .map((n) => `${shapeOf(n)}/${roleOf(n)}/${n.text}/${lane(laneOf(n))}`)
      .sort(),
    edges: doc.edges
      .filter(isFlow)
      .map((e) => `${names.get(e.source)}>${names.get(e.target)}:${String(e.data.label ?? '')}`)
      .sort(),
  };
}

const LOGIN = `---
title: Login
---
flowchart TD
  s(["Start"]) --> a["Enter password"]
  a --> d{"Correct?"}
  d -->|"yes"| w[["Open session"]]
  d -->|"no"| t{"More tries?"}
  t -->|"yes"| a
  t -->|"no"| l[/"Lock account"/]
  w --> e(["End"])
  l --> e
`;

const ORDERS = `flowchart LR
  subgraph L1 ["Customer"]
    s(["Start"])
    a["Place order"]
  end
  subgraph L2 ["Warehouse"]
    b{"In stock?"}
    c["Pack"]
    e(["End"])
  end
  s --> a --> b
  b -->|yes| c --> e
  b -->|no| a
`;

describe('Mermaid', () => {
  it('læser figurer, start og slut, tekst på pile og titel', () => {
    const { document, warnings } = read('mermaid-flowchart', LOGIN);
    expect(warnings).toEqual([]);
    expect(document.metadata.title).toBe('Login');
    const s = structure(document);
    expect(s.shapes).toContain('terminator/start/Start/null');
    expect(s.shapes).toContain('terminator/end/End/null');
    expect(s.shapes).toContain('predefined-process/null/Open session/null');
    expect(s.shapes).toContain('io/null/Lock account/null');
    expect(s.edges).toContain('More tries?>Enter password:yes');
  });

  it('læser subgraphs som baner og LR som vandret forløb', () => {
    const { document } = read('mermaid-flowchart', ORDERS);
    const s = structure(document);
    expect(s.direction).toBe('right');
    expect(s.lanes).toEqual(['Customer', 'Warehouse']);
    expect(s.shapes).toContain('decision/null/In stock?/Warehouse');
  });

  it.each(['graph TB', 'flowchart BT', 'flowchart RL'])('læser retningen %s', (head) => {
    const { document, warnings } = read('mermaid-flowchart', `${head}\n a --> b`);
    expect(document.nodes).toHaveLength(2);
    expect(directionOf(document)).toBe(head.endsWith('RL') ? 'right' : 'down');
    expect(warnings.length).toBe(head.endsWith('TB') ? 0 : 1);
  });

  it('læser udvidede former, kæder med & og tekst midt i pilen', () => {
    const { document } = read(
      'mermaid-flowchart',
      'flowchart TD\n a@{ shape: doc, label: "Report" } & b@{ shape: cyl, label: "Db" } --> c((x))\n c -- ok --> d{{Prep}}',
    );
    const s = structure(document);
    expect(s.shapes).toContain('document/null/Report/null');
    expect(s.shapes).toContain('database/null/Db/null');
    expect(s.shapes).toContain('connector/null/x/null');
    expect(s.shapes).toContain('preparation/null/Prep/null');
    expect(s.edges).toContain('x>Prep:ok');
    expect(s.edges).toHaveLength(3);
  });

  it('advarer om det, der ikke kan vises', () => {
    const { warnings } = read(
      'mermaid-flowchart',
      'flowchart TD\n a@{ shape: bolt } -.-> b\n classDef x fill:#fff\n click a call f()',
    );
    expect(warnings.join(' ')).toMatch(/bolt/);
    expect(warnings.join(' ')).toMatch(/arrow styles/);
    expect(warnings.join(' ')).toMatch(/styling/);
  });

  it('afviser tekst, der ikke er et flowchart', () => {
    expect(() => importer('mermaid-flowchart').import('sequenceDiagram\n a->>b: hi')).toThrow();
  });

  it.each([LOGIN, ORDERS])('giver samme diagram efter eksport og import', (source) => {
    const first = read('mermaid-flowchart', source).document;
    const { text, warnings } = write('mermaid', first);
    expect(warnings).toEqual([]);
    const again = read('mermaid-flowchart', text);
    expect(again.warnings).toEqual([]);
    expect(structure(again.document)).toEqual(structure(first));
  });

  it('beholder farver og linjeskift gennem eksport og import', () => {
    const base = read('mermaid-flowchart', 'flowchart TD\n a["One<br/>two"] --> b').document;
    const node = base.nodes[0];
    const coloured = {
      ...base,
      nodes: base.nodes.map((n) => (n === node ? { ...n, data: { ...n.data, color: 'teal' } } : n)),
    };
    const again = read('mermaid-flowchart', write('mermaid', coloured).text).document;
    expect(again.nodes[0]?.data.color).toBe('teal');
    expect(again.nodes[0]?.text).toBe('One\ntwo');
  });

  it('advarer om ikoner og figurer, Mermaid ikke har', () => {
    const doc = read('mermaid-flowchart', 'flowchart TD\n a --> b').document;
    const changed = {
      ...doc,
      nodes: doc.nodes.map((n, i) => ({
        ...n,
        data: { ...n.data, ...(i ? { shape: 'star' } : { icon: 'lucide:user' }) },
      })),
    };
    const { warnings } = write('mermaid', changed);
    expect(warnings.join(' ')).toMatch(/Icons/);
    expect(warnings.join(' ')).toMatch(/Star/);
  });
});

const PUML = `@startuml
title Login
|Client|
start
repeat
  :Enter password;
repeat while (Correct?) is (no) not (yes);
if (Active?) then (yes)
  |Server|
  :Open session|
else (no)
  |Server|
  :Refuse>
endif
while (More work?) is (yes)
  :Work;
endwhile (no)
stop
@enduml
`;

describe('PlantUML', () => {
  it('læser start, handlinger, if, while, repeat og baner', () => {
    const { document, warnings } = read('plantuml-flowchart', PUML);
    expect(warnings).toEqual([]);
    const s = structure(document);
    expect(document.metadata.title).toBe('Login');
    expect(s.lanes).toEqual(['Client', 'Server']);
    expect(s.edges).toContain('Correct?>Enter password:no');
    expect(s.edges).toContain('Correct?>Active?:yes');
    expect(s.edges).toContain('Work>More work?:');
    expect(s.shapes).toContain('predefined-process/null/Open session/Server');
    expect(s.shapes).toContain('io/null/Refuse/Server');
  });

  it('giver samme diagram efter eksport og import', () => {
    const first = read('plantuml-flowchart', PUML).document;
    const { text, warnings } = write('plantuml', first);
    expect(warnings).toEqual([]);
    const again = read('plantuml-flowchart', text);
    expect(again.warnings).toEqual([]);
    expect(structure(again.document)).toEqual(structure(first));
  });

  it('eksporterer et Mermaid-diagram med løkke som repeat eller while', () => {
    const login = read('mermaid-flowchart', LOGIN).document;
    const { text, warnings } = write('plantuml', login);
    const again = read('plantuml-flowchart', text).document;
    expect(warnings.filter((w) => /arrows/.test(w))).toEqual([]);
    expect(structure(again).edges).toContain('More tries?>Enter password:yes');
  });

  it('advarer om pile, der ikke kan udtrykkes', () => {
    const doc = read('mermaid-flowchart', 'flowchart TD\n a --> b\n a --> c').document;
    expect(write('plantuml', doc).warnings.join(' ')).toMatch(/cannot be expressed/);
  });

  it('advarer om fork og noter og springer dem over', () => {
    const { warnings } = read(
      'plantuml-flowchart',
      '@startuml\nstart\nfork\n:a;\nfork again\n:b;\nend fork\nnote right: hi\n@enduml',
    );
    expect(warnings.join(' ')).toMatch(/fork/);
    expect(warnings.join(' ')).toMatch(/note/);
  });
});

describe('PlantUML: en gren der slutter inde i en løkke', () => {
  const source = `flowchart TD
    s(["Start"]) --> a["Enter"] --> d{"Correct?"}
    d -->|yes| o["Open"] --> e(["End"])
    d -->|no| m{"Again?"}
    m -->|yes| a
    m -->|no| l["Lock"] --> e`;

  it('skriver stop i grenen og beholder forløbet', () => {
    const first = read('mermaid-flowchart', source).document;
    const { text, warnings } = write('plantuml', first);
    expect(warnings).toEqual([]);
    const again = read('plantuml-flowchart', text).document;
    expect(structure(again).edges).toEqual(structure(first).edges);
    expect(write('plantuml', again).text).toBe(text);
  });
});
