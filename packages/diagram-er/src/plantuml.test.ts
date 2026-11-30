// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { fromPlantUmlEr, toPlantUmlEr } from './plantuml';
import { comparable, docOf, shopDoc } from './test-utils';

const FIELDS = ['name', 'type', 'pk', 'fk', 'unique', 'nullable', 'default', 'relation'] as const;

describe('PlantUML ER', () => {
  it('eksporterer entity-blokke, påkrævede felter, standardværdier og relationer', () => {
    const text = toPlantUmlEr(shopDoc());
    expect(text).toContain(
      'entity customer {\n  * id : INT <<PK>>\n  --\n  * email : VARCHAR(255) <<UQ>>',
    );
    expect(text).toContain("  note : TEXT = ''");
    expect(text).toContain('orders }o..|| customer : places');
    expect(text).toContain('order_line }|--|| orders');
  });

  it('frem og tilbage uden tab af det PlantUML kan udtrykke', () => {
    const doc = shopDoc();
    const back = docOf(fromPlantUmlEr(toPlantUmlEr(doc)));
    expect(comparable(back, FIELDS)).toEqual(comparable(doc, FIELDS));
    expect(toPlantUmlEr(back)).toBe(toPlantUmlEr(doc));
  });

  it('læser aliaser, retningsord og citerede navne; ukendte linjer giver advarsler', () => {
    const { document, warnings } = fromPlantUmlEr(
      [
        '@startuml',
        "' kommentar",
        'entity "Order line" as ol {',
        '  * id : number <<PK>> <<FK>>',
        '}',
        'entity Product',
        'ol }|-up-|| Product',
        'something odd',
        '@enduml',
      ].join('\n'),
    );
    expect(document.nodes.map((n) => n.text)).toEqual(['Order line', 'Product']);
    expect(document.edges[0]?.data).toMatchObject({
      sourceCardinality: 'one-or-more',
      targetCardinality: 'one',
    });
    expect(warnings).toHaveLength(1);
  });
});
