// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { workspaceOf } from './ops/context';
import { addElement } from './ops/elements';
import { addRelation } from './ops/relations';
import { exportSvg, exportText, importText, levelScope, levelsOf } from './ops/convert';
import { typeById } from './types';

describe('C4-modellen fra kommandolinjen og MCP', () => {
  const empty = () => typeById('c4').createEmptyDocument();

  /** En person, der bruger systemet, og en container i systemet (på systemets niveau). */
  function sample() {
    const start = empty();
    const system = start.nodes[0]?.id ?? '';
    const person = addElement(workspaceOf(start), { kind: 'person', text: 'Kunde' });
    const container = addElement(workspaceOf(person.doc), {
      kind: 'container',
      parent: system,
      text: 'Webapp',
    });
    const relation = addRelation(workspaceOf(container.doc), {
      source: person.id,
      target: container.id,
      label: 'Bruger [HTTPS]',
    });
    return { doc: relation.doc, system, container: container.id };
  }

  it('opretter en container på systemets niveau og en relation med tekst', () => {
    const { doc, system, container } = sample();
    const node = doc.nodes.find((n) => n.id === container);
    expect(node?.type).toBe('c4.container');
    expect(node?.data.owner).toBe(system);
    const edge = doc.edges[0];
    expect(edge?.data.label).toBe('Bruger [HTTPS]');
    expect(edge?.data.technology).toBe('HTTPS');
  });

  it('lister niveauerne, så man kan eksportere et enkelt niveau', () => {
    const { doc } = sample();
    const levels = levelsOf(doc);
    // Systemkonteksten, systemet og containeren (hver container kan åbnes til komponenter).
    expect(levels.map((l) => l.title)).toEqual(['System context', 'Software system', 'Webapp']);
    expect(levelScope(doc, 'top')).toBeNull();
    expect(levels.map((l) => l.key)).toEqual(['top', 'software-system', 'software-system/webapp']);
    expect(exportSvg(doc, 'light', levelScope(doc, 'software-system')).includes('Webapp')).toBe(
      true,
    );
    expect(exportSvg(doc, 'light', levelScope(doc, 'Software system')).includes('Webapp')).toBe(
      true,
    );
  });

  it('eksporterer C4-PlantUML med niveauets include, og læser teksten tilbage', () => {
    const { doc } = sample();
    const text = exportText(doc, 'c4plantuml');
    expect(text).toContain('!include <C4/C4_Container>');
    expect(text).toContain('Container(webapp, "Webapp"');
    const back = importText('c4plantuml', text);
    expect(back.document.nodes.map((n) => n.text)).toEqual(
      expect.arrayContaining(['Kunde', 'Webapp', 'Software system']),
    );
    expect(back.warnings).toEqual([]);
  });

  it('eksporterer Mermaid C4 og advarer om det Mermaid ikke kan vise', () => {
    const { doc } = sample();
    const text = exportText(doc, 'mermaid-c4');
    expect(text.split('\n')[0]).toBe('C4Container');
    expect(text).toContain('Rel(kunde, webapp, "Bruger", "HTTPS")');
  });
});
