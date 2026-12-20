// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { layoutFlowchart } from '@schemawerk/diagram-flowchart';
import { workspaceOf } from './ops/context';
import { addElement, updateElement } from './ops/elements';
import { addRelation, updateRelation } from './ops/relations';
import { exportSvg, exportText, importText } from './ops/convert';
import { describeDocument } from './ops/describe';
import { typeById } from './types';

describe('Flowchart fra kommandolinjen og MCP', () => {
  const empty = () => typeById('flowchart').createEmptyDocument();

  /** To baner og en beslutning med ét trin i hver gren. */
  function sample() {
    let doc = empty();
    doc = { ...doc, nodes: [], edges: [] };
    const customer = addElement(workspaceOf(doc), { kind: 'lane-vertical', text: 'Kunde' });
    const shop = addElement(workspaceOf(customer.doc), { kind: 'lane-vertical', text: 'Lager' });
    const start = addElement(workspaceOf(shop.doc), { kind: 'start', parent: customer.id });
    const choice = addElement(workspaceOf(start.doc), {
      kind: 'decision',
      parent: shop.id,
      text: 'På lager?',
      color: 'teal',
    });
    const pack = addElement(workspaceOf(choice.doc), {
      kind: 'process',
      parent: shop.id,
      text: 'Pak',
    });
    const first = addRelation(workspaceOf(pack.doc), { source: start.id, target: choice.id });
    const yes = addRelation(workspaceOf(first.doc), { source: choice.id, target: pack.id });
    return { doc: yes.doc, customer: customer.id, shop: shop.id, pack: pack.id, yes: yes.id };
  }

  it('opretter baner, figurer og pile, og foreslår ja på pilen fra en beslutning', () => {
    const { doc, shop, pack, yes } = sample();
    expect(doc.nodes.find((n) => n.id === pack)?.data.lane).toBe(shop);
    expect(doc.edges.find((e) => e.id === yes)?.data.label).toBe('Yes');
    const rects = layoutFlowchart(doc).nodes;
    const [lane, step] = [rects.get(shop), rects.get(pack)];
    expect(step && lane && step.x >= lane.x && step.x + step.width <= lane.x + lane.width).toBe(
      true,
    );
    expect(JSON.stringify(describeDocument(doc))).toContain('På lager?');
  });

  it('retter tekst, farve og pile', () => {
    const { doc, pack, yes } = sample();
    let next = updateElement(workspaceOf(doc), { id: pack, text: 'Pak varer', color: 'blue' });
    next = updateRelation(workspaceOf(next), { id: yes, label: 'Ja' });
    expect(next.nodes.find((n) => n.id === pack)?.data.color).toBe('blue');
    expect(next.edges.find((e) => e.id === yes)?.data.label).toBe('Ja');
  });

  it('eksporterer til SVG, Mermaid og PlantUML og læser teksten tilbage', () => {
    const { doc } = sample();
    expect(exportSvg(doc, 'light')).toContain('Kunde');
    for (const [format, importer] of [
      ['mermaid', 'mermaid-flowchart'],
      ['plantuml', 'plantuml-flowchart'],
    ] as const) {
      const back = importText(importer, exportText(doc, format));
      expect(back.document.diagramType).toBe('flowchart');
      expect(back.document.nodes.map((n) => n.text)).toEqual(
        expect.arrayContaining(['Kunde', 'Lager', 'På lager?', 'Pak']),
      );
    }
  });
});
