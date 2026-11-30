// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { fromMermaidEr, toMermaidEr } from './mermaid';
import { comparable, docOf, shopDoc } from './test-utils';
import { validateErDiagram } from './validate';

const FIELDS = ['name', 'type', 'pk', 'fk', 'unique', 'comment', 'relation'] as const;

describe('Mermaid erDiagram', () => {
  it("eksporterer entiteter, nøgler, kommentarer og crow's foot", () => {
    const text = toMermaidEr(shopDoc());
    expect(text).toContain('erDiagram');
    expect(text).toContain('        VARCHAR(255) email UK');
    expect(text).toContain('        TEXT note "free text"');
    expect(text).toContain('        INT order_id PK, FK');
    expect(text).toContain('    orders }o..|| customer : "places"');
    expect(text).toContain('    order_line }|--|| orders : ""');
  });

  it('frem og tilbage uden tab af det Mermaid kan udtrykke', () => {
    const doc = shopDoc();
    const back = docOf(fromMermaidEr(toMermaidEr(doc)));
    expect(comparable(back, FIELDS)).toEqual(comparable(doc, FIELDS));
    expect(validateErDiagram(back)).toEqual([]);
    expect(toMermaidEr(back)).toBe(toMermaidEr(doc));
  });

  it('læser alle kardinaliteter, begge linjetyper, citerede navne og entiteter uden blok', () => {
    const text = [
      'erDiagram',
      '  %% en kommentar',
      '  "Order line" }|--o| PRODUCT : contains',
      '  A |o..o{ B : "x"',
      '  LONELY',
      '  PRODUCT {',
      '    string sku PK "varenummer"',
      '    int stock',
      '  }',
    ].join('\n');
    const { document, warnings } = fromMermaidEr(text);
    expect(warnings).toEqual([]);
    expect(document.nodes.map((n) => n.text)).toEqual([
      'Order line',
      'PRODUCT',
      'A',
      'B',
      'LONELY',
    ]);
    expect(
      document.edges.map((e) => [e.type, e.data.sourceCardinality, e.data.targetCardinality]),
    ).toEqual([
      ['er.identifying', 'one-or-more', 'zero-or-one'],
      ['er.non-identifying', 'zero-or-one', 'zero-or-more'],
    ]);
  });

  it('er robust over for halvfærdig og ugyldig tekst: advarsler, ikke fejl', () => {
    const { document, warnings } = fromMermaidEr(
      'erDiagram\n  A ||--o{ B\n  A {\n    int id PK\n    ???\n  C ||~~|| D : x',
    );
    expect(document.nodes.map((n) => n.text)).toEqual(['A', 'B']);
    expect(warnings.length).toBeGreaterThanOrEqual(2);
    expect(docOf(fromMermaidEr('')).nodes).toEqual([]);
    expect(fromMermaidEr('flowchart TD\n  a --> b').warnings.length).toBeGreaterThan(0);
  });
});
