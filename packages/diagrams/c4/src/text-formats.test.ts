// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createDocument, type Command, type DiagramDocument } from '@schemawerk/core';
import { addElement, connect, setLinkText } from './commands';
import { ARROW, BOUNDARY, CONTAINER, PERSON, SYSTEM, COMPONENT } from './constants';
import { buildC4Example } from './examples/build';
import { C4_EXAMPLES } from './examples/sources';
import { exportMermaid, exportNotes, exportPlantUml } from './text-export';
import { importMacros, isMermaidC4, isPlantUml } from './text-import';
import { callArgs } from './macro-read';
import { c4TextFormats } from './text-formats';
import { setElementIcon, setElementColor } from './commands';

const base = () =>
  createDocument({ id: 'd', diagramType: 'c4', title: 'Test', now: '2026-01-01T00:00:00.000Z' });

/** Et lille system med en container med database og en komponent, samt en relation med teknologi. */
function sample(): DiagramDocument {
  let doc = base();
  const apply = (r: { command: Command }) => {
    doc = r.command.apply(doc).doc;
  };
  const at = { x: 0, y: 0 };
  const person = addElement(doc, PERSON, {
    id: 'kunde',
    at,
    exact: true,
    text: 'Kunde',
    description: 'Køber',
  });
  apply(person);
  const system = addElement(doc, SYSTEM, { id: 'shop', at, exact: true, text: 'Shop' });
  apply(system);
  const boundary = addElement(doc, BOUNDARY, {
    id: 'grp',
    at,
    exact: true,
    text: 'Shop-grænsen',
    boundaryKind: 'system',
    scope: 'shop',
  });
  apply(boundary);
  const db = addElement(doc, CONTAINER, {
    id: 'db',
    at,
    exact: true,
    text: 'Database',
    technology: 'PostgreSQL',
    shape: 'database',
    scope: 'shop',
    zone: 'grp',
  });
  apply(db);
  const rel = connect(doc, 'kunde', 'shop', ARROW);
  if (!rel) throw new Error('rel');
  apply(rel);
  const label = setLinkText(
    doc,
    rel.edgeId,
    JSON.stringify({ label: 'Bruger', technology: 'HTTPS' }),
  );
  if (label) doc = label.apply(doc).doc;
  return doc;
}

describe('C4-PlantUML eksport', () => {
  it('skriver niveau, elementer, grænser og relationer', () => {
    const text = exportPlantUml(sample());
    expect(text).toContain('!include <C4/C4_Container>');
    expect(text).toContain('Person(kunde, "Kunde", "Køber")');
    expect(text).toMatch(/System_Boundary\(\w+, "Shop-grænsen"\) \{/);
    expect(text).toContain('ContainerDb(database, "Database", "PostgreSQL")');
    expect(text).toContain('Rel(kunde, shop, "Bruger", "HTTPS")');
    expect(text.trimEnd().endsWith('@enduml')).toBe(true);
  });

  it('bruger C4_Context når der kun er personer og systemer', () => {
    const doc = addElement(base(), SYSTEM, {
      id: 's',
      at: { x: 0, y: 0 },
      exact: true,
      text: 'Alene',
    }).command.apply(base()).doc;
    expect(exportPlantUml(doc)).toContain('!include <C4/C4_Context>');
  });

  it('skriver SHOW_LEGEND, når forklaringen er slået til', () => {
    const doc = sample();
    const on = { ...doc, styles: { '@document': { legend: true } } };
    expect(exportPlantUml(on)).toContain('SHOW_LEGEND()');
  });
});

describe('Mermaid C4 eksport', () => {
  it('bruger headeren for niveauet', () => {
    expect(exportMermaid(sample()).split('\n')[0]).toBe('C4Container');
  });
});

describe('advarsler ved eksport', () => {
  it('nævner ikoner, farver og former, som ikke kan vises', () => {
    let doc = sample();
    const icon = setElementIcon(doc, 'db', 'lucide:database');
    if (icon) doc = icon.apply(doc).doc;
    const color = setElementColor(doc, 'shop', 'red');
    if (color) doc = color.apply(doc).doc;
    const notes = exportNotes(doc, false);
    expect(notes).toContain('Icons are not exported.');
    expect(notes).toContain('Colours are not exported.');
  });

  it('nævner forklaringen kun for Mermaid', () => {
    const doc = { ...sample(), styles: { '@document': { legend: true } } };
    expect(exportNotes(doc, false)).not.toContain('The legend is not shown in Mermaid C4.');
    expect(exportNotes(doc, true)).toContain('The legend is not shown in Mermaid C4.');
  });

  it('nævner browser og mobilapp, som eksporteres som containere', () => {
    let doc = base();
    doc = addElement(doc, CONTAINER, {
      id: 'w',
      at: { x: 0, y: 0 },
      exact: true,
      text: 'Web',
      shape: 'browser',
      scope: null,
    }).command.apply(doc).doc;
    expect(exportNotes(doc, false)).toContain(
      'Browser and mobile app are exported as plain containers.',
    );
  });
});

describe('runde tur', () => {
  for (const example of C4_EXAMPLES)
    for (const [name, exporter] of [
      ['C4-PlantUML', exportPlantUml],
      ['Mermaid C4', exportMermaid],
    ] as const)
      it(`${example.id} i ${name} giver samme tekst efter import og eksport`, () => {
        const doc = buildC4Example(example, 'da');
        const first = exporter(doc);
        const imported = importMacros(first);
        expect(exporter(imported.document)).toBe(first);
      });

  it('bevarer relationens tekst og teknologi', () => {
    const back = importMacros(exportPlantUml(sample())).document;
    const edge = back.edges[0];
    expect(edge?.data.label).toBe('Bruger [HTTPS]');
    expect(edge?.data.technology).toBe('HTTPS');
  });

  it('bevarer databaseformen og grænsen', () => {
    const back = importMacros(exportPlantUml(sample())).document;
    const db = back.nodes.find((n) => n.text === 'Database');
    expect(db?.data.shape).toBe('database');
    expect(back.nodes.find((n) => n.type === BOUNDARY)?.data.kind).toBe('system');
  });
});

describe('import', () => {
  it('kender C4-PlantUML og Mermaid C4', () => {
    expect(isPlantUml('@startuml\nPerson(a, "A")\n@enduml')).toBe(true);
    expect(isPlantUml('!include <C4/C4_Context>')).toBe(true);
    // Et almindeligt PlantUML-klassediagram er ikke C4 og må ikke tages af C4-importen.
    expect(isPlantUml('@startuml\nclass Kunde\nclass Ordre\n@enduml')).toBe(false);
    expect(isMermaidC4('C4Context\nPerson(a, "A")')).toBe(true);
    expect(isMermaidC4('architecture-beta')).toBe(false);
  });

  it('advarer om ukendte makroer og !include, men ikke om C4-includes', () => {
    const text = [
      '@startuml',
      '!include <C4/C4_Context>',
      '!include <other/lib>',
      'Person(a, "A", "")',
      'UpdateLayoutConfig($c4ShapeInRow="3")',
      '@enduml',
    ].join('\n');
    const result = importMacros(text);
    const skipped = result.warnings.find((w) => w.includes('Not imported'));
    expect(skipped).toContain('!include <other/lib>');
    expect(skipped).toContain('UpdateLayoutConfig');
    expect(skipped).not.toContain('C4_Context');
    expect(result.document.nodes).toHaveLength(1);
  });

  it('gør de ukendte relationer til en advarsel og springer dem over', () => {
    const result = importMacros('Person(a, "A")\nRel(a, mangler, "Hej")');
    expect(result.warnings.join(' ')).toContain('Relation between unknown elements: a → mangler.');
    expect(result.document.edges).toHaveLength(0);
  });

  it('beholder elementer i en grænse, der ikke er lukket', () => {
    const result = importMacros('System_Boundary(g, "G") {\nContainer(c, "C", "Tech", "D")');
    expect(result.document.nodes.some((n) => n.text === 'C')).toBe(true);
    expect(result.warnings.join(' ')).toContain('not closed');
  });

  it('læser legend og ekstern container med database', () => {
    const result = importMacros(
      '@startuml\nContainerDb_Ext(x, "X", "SQL", "Ekstern")\nSHOW_LEGEND()\n@enduml',
    );
    const node = result.document.nodes[0];
    expect(node?.data.external).toBe(true);
    expect(node?.data.shape).toBe('database');
    expect(result.document.styles['@document']).toMatchObject({ legend: true });
  });

  it('advarer om den form Systemdb ikke kan gemme', () => {
    const result = importMacros('SystemDb(s, "Lager")');
    expect(result.warnings.join(' ')).toContain('The shape is not kept for: s (database).');
  });

  it('kaster hvis teksten ikke indeholder C4-elementer', () => {
    expect(() => importMacros('hej verden\nikke noget her')).toThrow();
  });

  it('opretter ejeren, hvis en container står i en systemgrænse uden et system', () => {
    const result = importMacros(
      'System_Boundary(g, "Lager") {\nContainer(c, "Lagerdel", "Node", "")\n}',
    );
    const owner = result.document.nodes.find((n) => n.type === SYSTEM && n.text === 'Lager');
    const container = result.document.nodes.find((n) => n.type === CONTAINER);
    expect(owner).toBeDefined();
    expect(container?.data.owner).toBe(owner?.id);
  });

  it('advarer om et gentaget alias', () => {
    const result = importMacros('Person(a, "A")\nPerson(a, "B")');
    expect(result.warnings.join(' ')).toContain('The alias a is declared twice');
    expect(result.document.nodes).toHaveLength(1);
  });
});

describe('argumenter', () => {
  it('respekterer komma i anførselstegn', () => {
    expect(callArgs('a, "Hej, verden", ""')).toEqual(['a', 'Hej, verden', '']);
  });

  it('afkoder Mermaid-anførselstegn', () => {
    expect(callArgs('x, "sagde #quot;hej#quot;"')).toEqual(['x', 'sagde "hej"']);
  });
});

describe('typen', () => {
  it('har to eksportformater, hvert også for et enkelt niveau, og to importformater', () => {
    expect(c4TextFormats.textExports?.map((f) => f.id)).toEqual([
      'c4plantuml',
      'mermaid-c4',
      'c4plantuml-level',
      'mermaid-c4-level',
    ]);
    expect(c4TextFormats.textImports?.map((f) => f.id)).toEqual(['c4plantuml', 'mermaid-c4']);
  });

  it('skriver komponenter og containere i niveauet for komponenter', () => {
    let doc = sample();
    doc = addElement(doc, COMPONENT, {
      id: 'k',
      at: { x: 0, y: 0 },
      exact: true,
      text: 'Kontrol',
      scope: 'db',
    }).command.apply(doc).doc;
    expect(exportPlantUml(doc)).toContain('!include <C4/C4_Component>');
  });
});
