// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { mermaidWarnings, toMermaidArchitecture } from './mermaid';
import { fromMermaidArchitecture } from './mermaid-import';
import { buildArchitectureExample } from './examples/build';
import { ARCHITECTURE_EXAMPLES, type ArchitectureExample } from './examples/sources';
import { iconOf, zoneOf } from './model';

const SOURCE = [
  'architecture-beta',
  '  group cloud(cloud)[Cloud]',
  '  service db(database)[Database] in cloud',
  '  service disk(disk)[Disk] in cloud',
  '  service web(internet)[Web]',
  '  junction j1',
  '  web:R --> L:j1',
  '  j1:R -- L:db',
  '  db:B <--> T:disk',
].join('\n');

describe('Mermaid architecture-beta', () => {
  it('læser grupper, services, junctions og kanter', () => {
    const { document: doc, warnings } = fromMermaidArchitecture(SOURCE);
    expect(warnings).toEqual([]);
    const by = (text: string) => {
      const found = doc.nodes.find((n) => n.text === text);
      if (!found) throw new Error(`mangler ${text}`);
      return found;
    };
    expect(zoneOf(by('Database'))).toBe(by('Cloud').id);
    expect(iconOf(by('Database'))).toBe('lucide:database');
    expect(iconOf(by('Disk'))).toBe('lucide:hard-drive');
    expect(iconOf(by('Web'))).toBe('lucide:globe');
    expect(doc.edges.map((e) => e.type)).toEqual(['arch.arrow', 'arch.line', 'arch.both']);
  });

  it('bevarer struktur gennem en rundtur', () => {
    const first = fromMermaidArchitecture(SOURCE).document;
    const second = fromMermaidArchitecture(toMermaidArchitecture(first)).document;
    const shape = (doc: typeof first) => ({
      nodes: doc.nodes.map((n) => [n.type, n.text, iconOf(n)]).sort(),
      edges: doc.edges.map((e) => e.type).sort(),
    });
    expect(shape(second)).toEqual(shape(first));
  });

  it('advarer om det, der ikke kan udtrykkes', () => {
    const hybrid = buildArchitectureExample(
      ARCHITECTURE_EXAMPLES.find((e) => e.id === 'hybrid') as ArchitectureExample,
      'en',
    );
    const warnings = mermaidWarnings(hybrid).join('\n');
    expect(warnings).toContain('no edge text');
    expect(warnings).toContain('Descriptions');
    expect(warnings).toContain('Colors');
    expect(warnings).toContain('People');
    expect(warnings).toContain('Warehouse system');
  });

  it('springer ulæselige linjer over med en advarsel og afviser andre tekster', () => {
    const result = fromMermaidArchitecture('architecture-beta\n  volapyk');
    expect(result.warnings[0]).toContain('volapyk');
    expect(() => fromMermaidArchitecture('flowchart TD')).toThrow();
  });
});
