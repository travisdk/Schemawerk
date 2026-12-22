// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { fromMermaidState } from './mermaid';
import { fromPlantUmlState, toPlantUmlState } from './plantuml';

const activitiesOf = (text: string, name: string) =>
  (fromPlantUmlState(text).nodes.find((n) => n.text === name)?.data.activities ?? []) as string[];

describe('aktiviteter i tilstandsdeklarationen', () => {
  it('PlantUML: «state Ny : entry / …» giver en aktivitet på Ny', () => {
    expect(activitiesOf('@startuml\nstate Ny : entry / send sagsnummer\n@enduml', 'Ny')).toEqual([
      'entry / send sagsnummer',
    ]);
  });

  it('PlantUML: en deklaration med aktivitet og en efterfølgende aktivitetslinje samles', () => {
    expect(
      activitiesOf(
        '@startuml\nstate Ny : entry / send sagsnummer\nNy : do / vent\nNy : exit / luk\n@enduml',
        'Ny',
      ),
    ).toEqual(['entry / send sagsnummer', 'do / vent', 'exit / luk']);
  });

  it('PlantUML: en deklaration med anførselstegn og alias får også sin aktivitet', () => {
    expect(
      activitiesOf('@startuml\nstate "Ny ordre" as N1 : entry / log\n@enduml', 'Ny ordre'),
    ).toEqual(['entry / log']);
  });

  it('PlantUML: aktiviteten bevares ved eksport og ny import', () => {
    const once = fromPlantUmlState('@startuml\nstate Ny : entry / send sagsnummer\n@enduml');
    const again = fromPlantUmlState(toPlantUmlState(once));
    expect(again.nodes.find((n) => n.text === 'Ny')?.data.activities).toEqual([
      'entry / send sagsnummer',
    ]);
  });

  it('Mermaid: samme form giver samme aktivitet', () => {
    const doc = fromMermaidState(
      'stateDiagram-v2\n  state Ny : entry / send sagsnummer\n  [*] --> Ny\n',
    );
    expect(doc.nodes.find((n) => n.text === 'Ny')?.data.activities).toEqual([
      'entry / send sagsnummer',
    ]);
  });

  it('en tilstand uden aktivitet og en choice-deklaration er uændrede', () => {
    const doc = fromPlantUmlState(
      '@startuml\nstate Ny\nstate valg <<choice>>\nstate Gammel {\n  [*] --> Ny\n}\n@enduml',
    );
    expect(doc.nodes.find((n) => n.text === 'Ny')?.data.activities).toBeUndefined();
    expect(doc.nodes.map((n) => n.type)).toContain('uml.choice');
  });
});
