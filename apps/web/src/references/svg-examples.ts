// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';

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
];
