// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Bevidst over 250 linjer: filen er mest eksempeltekster (data) til testene, samlet ét sted.
import {
  importResult,
  type DiagramDocument,
  type DiagramType,
  type JsonValue,
} from '@schemawerk/core';
import { createErType } from '@schemawerk/diagram-er';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import { createUmlActivityType } from '@schemawerk/diagram-uml-activity';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createUmlSequenceType } from '@schemawerk/diagram-uml-sequence';
import { createUmlStateType } from '@schemawerk/diagram-uml-state';
import { createUmlUseCaseType } from '@schemawerk/diagram-uml-usecase';

/** Repræsentative eksempeldokumenter for alle seks diagramtyper (til SVG-referencer og tests). */

/** Et eksempeldokument til SVG-referencerne, beskrevet som tekst til en importør. */
export interface Example {
  readonly name: string;
  readonly type: string;
  readonly importer: string;
  readonly text: string;
  readonly orthogonal?: boolean;
  /** Valgfri efterbehandling af det importerede (fx flyt noder, så linjer skal uden om). */
  readonly edit?: (doc: DiagramDocument) => DiagramDocument;
}

const lines = (...rows: string[]) => rows.join('\n');

const MIND_MAP = lines(
  '# Projekt',
  '- Mål',
  '  - Kunder',
  '  - Budget',
  '    - Løn',
  '    - Udstyr',
  '- Plan',
  '  - Fase 1',
  '  - Fase 2',
  '  - Lang overskrift der skal ombrydes over flere linjer',
  '- Risiko',
  '- Team',
  '  - Udvikling',
  '  - Test',
);

const CLASSES = lines(
  '@startuml',
  'title Webshop',
  'abstract class Vare {',
  '  - navn: String',
  '  - pris: int',
  '  + rabat(procent: int): int',
  '}',
  'class Bog {',
  '  - forfatter: String',
  '}',
  'class Film',
  'interface Fragtbar {',
  '  + vægt(): int',
  '}',
  'class Ordre {',
  '  - dato: Date',
  '  + total(): int',
  '}',
  'class Ordrelinje',
  'class Kunde',
  'enum Status {',
  '  NY',
  '  BETALT',
  '}',
  'Bog --|> Vare',
  'Film --|> Vare',
  'Bog ..|> Fragtbar',
  'Ordre *-- "1..*" Ordrelinje',
  'Ordrelinje --> "1" Vare',
  'Kunde "1" -- "0..*" Ordre : afgiver',
  'Ordre --> Status',
  'Kunde --> Kunde : anbefaler',
  'Ordre o-- Kunde',
  '@enduml',
);

/** Et større gitter af klasser, hvor mange relationer skal uden om andre klasser. */
function classGrid(columns: number, rows: number): string {
  const out = ['@startuml'];
  const name = (c: number, r: number) => `K${r}_${c}`;
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) out.push(`class ${name(c, r)}`);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
      if (c + 1 < columns && (r + c) % 2 === 0) out.push(`${name(c, r)} -- ${name(c + 1, r)}`);
      if (r + 1 < rows && (r * c) % 3 !== 1) out.push(`${name(c, r)} --> ${name(c, r + 1)}`);
      if (c + 2 < columns && r + 1 < rows && (r + c) % 3 === 0)
        out.push(`${name(c, r)} --|> ${name(c + 2, r + 1)}`);
    }
  out.push('@enduml');
  return out.join('\n');
}

const USE_CASES = lines(
  '@startuml',
  'left to right direction',
  'actor "Kunde" as A1',
  'actor "VIP" as A2',
  'actor "Lager" as A3',
  'rectangle "Webshop" {',
  '  usecase "Bestil vare" as UC1',
  '  usecase "Betal" as UC2',
  '  usecase "Brug rabat" as UC4',
  '}',
  'usecase "Log ind" as UC3',
  'A1 -- UC1',
  'A1 -- UC3',
  'UC1 ..> UC2 : <<include>>',
  'UC4 ..> UC1 : <<extend>>',
  'A2 --|> A1',
  'A3 -- UC1',
  '@enduml',
);

const STATES = lines(
  '@startuml',
  'state "Klar" as S1',
  'state "Kører" as S2 {',
  '  state "Accelererer" as S3',
  '  state "Kører jævnt" as S4',
  '  [*] --> S3',
  '  S3 --> S4 : fart nået',
  '}',
  'S2 : entry / tænd motor',
  'state C1 <<choice>>',
  '[*] --> S1',
  'S1 --> S2 : start',
  'S2 --> S1 : stop [ingen fejl]',
  'S1 --> S1 : tik / tæl',
  'S2 --> C1 : færdig',
  'C1 --> [*] : ok',
  'C1 --> S1 : igen',
  '@enduml',
);

const ACTIVITY = lines(
  'flowchart TD',
  '  s@{ shape: sm-circ }',
  '  subgraph L1 ["Salg"]',
  '    a("Modtag ordre")',
  '    d{"På lager?"}',
  '  end',
  '  subgraph L2 ["Lager"]',
  '    p("Pak vare")',
  '    b("Bestil hjem")',
  '  end',
  '  e@{ shape: fr-circ }',
  '  s --> a --> d',
  '  d -->|ja| p',
  '  d -->|nej| b',
  '  b --> p',
  '  p --> e',
);

const SEQUENCE = lines(
  '@startuml',
  'actor Kunde',
  'participant Webshop',
  'database Lager',
  'Kunde -> Webshop : bestil',
  'activate Webshop',
  'Webshop -> Lager : reservér',
  'alt på lager',
  '  Lager --> Webshop : ok',
  'else udsolgt',
  '  Lager --> Webshop : fejl',
  'end',
  'loop hver vare',
  '  Webshop -> Webshop : beregn pris',
  'end',
  'Webshop --> Kunde : kvittering',
  'deactivate Webshop',
  '@enduml',
);

const ER = lines(
  'erDiagram',
  '  CUSTOMER ||--o{ ORDERS : places',
  '  ORDERS ||--|{ ORDER_LINE : contains',
  '  PRODUCT ||..o{ ORDER_LINE : "appears in"',
  '  CUSTOMER |o..o| LOYALTY_CARD : holds',
  '  CUSTOMER {',
  '    int id PK',
  '    string email UK "login"',
  '  }',
  '  ORDERS {',
  '    int id PK',
  '    int customer_id FK',
  '    date placed',
  '  }',
  '  ORDER_LINE {',
  '    int order_id PK, FK',
  '    int line_no PK',
  '    int product_id FK',
  '  }',
  '  PRODUCT {',
  '    string sku PK',
  '  }',
  '  LOYALTY_CARD {',
  '    int customer_id PK, FK',
  '  }',
);

/** Flytter klassen med navnet `name` til (x, y), så linjer skal finde vej om den. */
const placeClass =
  (name: string, x: number, y: number) =>
  (doc: DiagramDocument): DiagramDocument => ({
    ...doc,
    nodes: doc.nodes.map((n) => (n.text === name ? { ...n, data: { ...n.data, x, y } } : n)),
  });

export const EXAMPLES: readonly Example[] = [
  { name: 'mindmap', type: 'mindmap', importer: 'markdown', text: MIND_MAP },
  { name: 'class-straight', type: 'uml-class', importer: 'plantuml', text: CLASSES },
  {
    name: 'class-orthogonal',
    type: 'uml-class',
    importer: 'plantuml',
    text: CLASSES,
    orthogonal: true,
  },
  {
    name: 'class-orthogonal-obstacle',
    type: 'uml-class',
    importer: 'plantuml',
    text: CLASSES,
    orthogonal: true,
    edit: placeClass('Status', 260, 140),
  },
  { name: 'class-grid-straight', type: 'uml-class', importer: 'plantuml', text: classGrid(6, 5) },
  {
    name: 'class-grid-orthogonal',
    type: 'uml-class',
    importer: 'plantuml',
    text: classGrid(6, 5),
    orthogonal: true,
  },
  { name: 'usecase-straight', type: 'uml-usecase', importer: 'plantuml-usecase', text: USE_CASES },
  {
    name: 'usecase-orthogonal',
    type: 'uml-usecase',
    importer: 'plantuml-usecase',
    text: USE_CASES,
    orthogonal: true,
  },
  { name: 'state-straight', type: 'uml-state', importer: 'plantuml-state', text: STATES },
  {
    name: 'state-orthogonal',
    type: 'uml-state',
    importer: 'plantuml-state',
    text: STATES,
    orthogonal: true,
  },
  { name: 'activity-straight', type: 'uml-activity', importer: 'mermaid-activity', text: ACTIVITY },
  {
    name: 'activity-orthogonal',
    type: 'uml-activity',
    importer: 'mermaid-activity',
    text: ACTIVITY,
    orthogonal: true,
  },
  { name: 'sequence', type: 'uml-sequence', importer: 'plantuml-sequence', text: SEQUENCE },
  { name: 'er-straight', type: 'er', importer: 'mermaid-er', text: ER },
  { name: 'er-orthogonal', type: 'er', importer: 'mermaid-er', text: ER, orthogonal: true },
];

export const types: Record<string, DiagramType> = Object.fromEntries(
  [
    createMindMapType({}),
    createUmlClassType({}),
    createUmlUseCaseType({}),
    createUmlStateType({}),
    createUmlActivityType({}),
    createUmlSequenceType({}),
    createErType({}),
  ].map((type) => [type.id, type]),
);

/** Erstatter tilfældige id'er med faste (n1, n2 … / e1, e2 …), også hvor data henviser til dem. */
function stableIds(doc: DiagramDocument): DiagramDocument {
  const ids = new Map<string, string>();
  doc.nodes.forEach((n, i) => ids.set(n.id, `n${i + 1}`));
  doc.edges.forEach((e, i) => ids.set(e.id, `e${i + 1}`));
  const remap = (value: JsonValue): JsonValue => {
    if (typeof value === 'string') return ids.get(value) ?? value;
    if (Array.isArray(value)) return value.map(remap);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v)]));
    return value;
  };
  const id = (old: string) => ids.get(old) ?? old;
  return {
    ...doc,
    id: 'reference',
    nodes: doc.nodes.map((n) => ({ ...n, id: id(n.id), data: remap(n.data) as typeof n.data })),
    edges: doc.edges.map((e) => ({
      ...e,
      id: id(e.id),
      source: id(e.source),
      target: id(e.target),
      data: remap(e.data) as typeof e.data,
    })),
    styles: Object.fromEntries(
      Object.entries(doc.styles).map(([k, v]) => [id(k), remap(v) as typeof v]),
    ),
  };
}

export function build(example: Example): DiagramDocument {
  const type = types[example.type];
  const importer = type?.textImports?.find((i) => i.id === example.importer);
  if (!type || !importer) throw new Error(`Mangler importør ${example.importer}`);
  const doc = stableIds(importResult(importer.import(example.text)).document);
  const edited = example.edit ? example.edit(doc) : doc;
  // Referencerne vælger selv linjeføringen, så de ikke følger den automatiske standard.
  if (example.type === 'mindmap' || example.type === 'uml-sequence') return edited;
  const routing = example.orthogonal ? 'orthogonal' : 'straight';
  return { ...edited, styles: { ...edited.styles, '@document': { routing } } };
}
