// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  parseDocument,
  serializeDocument,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { applyBases, basesCommand, basesToHide, hasHiddenBases } from './bases';
import { classSpecOf, stereotypeLabelOf } from './class-text';
import { CLASS_NODE, GENERALIZATION, UML_CLASS_TYPE_ID } from './constants';
import { measureClass } from './layout';
import { toMermaidClass } from './mermaid';

const cls = (id: string, text: string, attributes: string[] = []): DiagramNode => ({
  id,
  type: CLASS_NODE,
  text,
  data: { x: 0, y: 0, attributes, operations: [] },
});

const inherits = (id: string, from: string, to: string): DiagramEdge => ({
  id,
  type: GENERALIZATION,
  source: from,
  target: to,
  data: {},
});

/** Entity<TId> arves af Artist, Venue og Gig (tre); Lookup arves kun af to. */
function sample(): DiagramDocument {
  const nodes = [
    cls('entity', 'Entity<TId>', ['Id: TId']),
    cls('artist', 'Artist', ['Name: string']),
    cls('venue', 'Venue', ['City: string']),
    cls('gig', 'Gig', ['Fee: decimal']),
    cls('lookup', 'Lookup<TKey>'),
    cls('country', 'Country'),
    cls('region', 'Region'),
    cls('genre', 'Genre'),
  ];
  const edges = [
    inherits('e1', 'artist', 'entity'),
    inherits('e2', 'venue', 'entity'),
    inherits('e3', 'gig', 'entity'),
    inherits('e4', 'country', 'lookup'),
    inherits('e5', 'region', 'lookup'),
    inherits('e6', 'genre', 'artist'),
  ];
  return createDocument({
    id: 'doc',
    diagramType: UML_CLASS_TYPE_ID,
    title: 'Test',
    nodes,
    edges,
    now: '2026-12-13T00:00:00.000Z',
  });
}

const visibleIds = (doc: DiagramDocument) => doc.nodes.map((n) => n.id).sort();

describe('skjul fælles basisklasser', () => {
  it('skjuler en basisklasse, som mindst tre andre klasser arver fra', () => {
    expect(basesToHide(sample())).toEqual(['entity']);
  });

  it('skjuler ikke en basisklasse med to afledte klasser', () => {
    const hidden = applyBases(sample(), true);
    expect(visibleIds(hidden)).toContain('lookup');
    expect(hidden.hidden?.nodes.map((n) => n.id)).toEqual(['entity']);
  });

  it('fjerner arvepilene til den skjulte basisklasse, også dem der er skjult med den', () => {
    const doc = applyBases(sample(), true);
    expect(doc.edges.some((e) => e.target === 'entity')).toBe(false);
    expect(doc.hidden?.edges.filter((e) => e.target === 'entity')).toHaveLength(3);
    expect(hasHiddenBases(doc)).toBe(true);
  });

  it('viser basisklassens navn uden typeargumenter som stereotype på de afledte klasser', () => {
    const doc = applyBases(sample(), true);
    const artist = doc.nodes.find((n) => n.id === 'artist');
    expect(artist?.data.hiddenBases).toEqual(['Entity']);
    const spec = classSpecOf(artist as DiagramNode);
    expect(stereotypeLabelOf(spec)).toBe('Entity');
    expect(spec.stereotype).toBeNull();
    expect(measureClass(artist as DiagramNode).data.stereotypeLabel).toBe('Entity');
  });

  it('kombinerer basisklassens navn med klassens egen stereotype', () => {
    const doc = sample();
    const abstractArtist = {
      ...doc.nodes[1],
      data: { ...doc.nodes[1]?.data, stereotype: 'abstract' },
    } as DiagramNode;
    const withAbstract = {
      ...doc,
      nodes: [doc.nodes[0], abstractArtist, ...doc.nodes.slice(2)],
    } as DiagramDocument;
    const hidden = applyBases(withAbstract, true);
    const artist = hidden.nodes.find((n) => n.id === 'artist') as DiagramNode;
    expect(measureClass(artist).data.stereotypeLabel).toBe('Entity, abstract');
    expect(measureClass(artist).data.stereotype).toBe('abstract');
  });

  it('gør intet tabt, når valget slås fra igen', () => {
    const original = sample();
    const shown = applyBases(applyBases(original, true), false);
    expect(hasHiddenBases(shown)).toBe(false);
    expect(shown.hidden).toBeUndefined();
    expect(visibleIds(shown)).toEqual(visibleIds(original));
    expect(shown.edges.map((e) => e.id).sort()).toEqual(original.edges.map((e) => e.id).sort());
    const plain = (n: DiagramNode) => ({
      ...n,
      data: { attributes: n.data.attributes, operations: n.data.operations },
    });
    expect(shown.nodes.map(plain).sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      original.nodes.map(plain).sort((a, b) => a.id.localeCompare(b.id)),
    );
    expect(shown.nodes.some((n) => n.data.hiddenBases !== undefined)).toBe(false);
  });

  it('gemmer det skjulte i filen, og åbner den igen på samme måde', () => {
    const hidden = applyBases(sample(), true);
    const parsed = parseDocument(serializeDocument(hidden));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(visibleIds(parsed.document)).toEqual(visibleIds(hidden));
    expect(parsed.document.hidden?.nodes.map((n) => n.id)).toEqual(['entity']);
    expect(parsed.document.hidden?.edges).toHaveLength(3);
  });

  it('en fil uden skjulte elementer gemmes uden sektionen hidden', () => {
    expect(serializeDocument(sample())).not.toContain('"hidden"');
  });

  it('en version 4-fil åbnes og migreres til version 5', () => {
    const text = serializeDocument(sample()).replace('"schemaVersion": 5', '"schemaVersion": 4');
    const parsed = parseDocument(text);
    expect(parsed.ok && parsed.migratedFrom).toBe(4);
  });

  it('Mermaid-eksporten tager basisklassen og arven med, også når den er skjult', () => {
    // Aliasnumrene (C1, C2 …) følger rækkefølgen af elementerne, og de skjulte kommer sidst; det ændrer ikke diagrammet.
    const lines = (text: string) =>
      text
        .replace(/\bC\d+\b/g, 'C')
        .split('\n')
        .sort();
    expect(lines(toMermaidClass(applyBases(sample(), true)))).toEqual(
      lines(toMermaidClass(sample())),
    );
    expect(toMermaidClass(applyBases(sample(), true))).toContain('Entity');
  });

  it('kommandoen kan fortrydes, så det før-skjulte diagram er det samme', () => {
    const doc = sample();
    const cmd = basesCommand(true);
    const hidden = cmd.apply(doc);
    expect(hasHiddenBases(hidden.doc)).toBe(true);
    const restored = hidden.inverse.apply(hidden.doc);
    expect(restored.doc).toBe(doc);
  });
});
