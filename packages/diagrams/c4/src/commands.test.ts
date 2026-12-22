// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type Command, type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import {
  addElement,
  connect,
  deleteC4Element,
  editElementText,
  ownerFor,
  setElementShape,
  setLinkText,
} from './commands';
import { ARROW, BOUNDARY, CONTAINER, COMPONENT, PERSON, SYSTEM } from './constants';
import { setLegend } from './legend';

const empty = (): DiagramDocument =>
  createDocument({ id: 'd', diagramType: 'c4', title: 'T', now: '2026-01-01T00:00:00.000Z' });

const apply = (doc: DiagramDocument, command: Command | null) =>
  command ? command.apply(doc).doc : doc;

/** Et element oprettes med sin ejer ud fra det niveau det står på. */
/** Den værdi testen forventer; mangler den, fejler testen med det samme. */
function need<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler værdien');
  return value;
}

describe('C4-kommandoer: ejer ved oprettelse', () => {
  it('en container oprettet på systemniveau hører til systemet', () => {
    const doc = apply(
      empty(),
      addElement(empty(), SYSTEM, { at: { x: 0, y: 0 }, exact: true }).command,
    );
    const system = need(doc.nodes[0]).id;
    expect(ownerFor(CONTAINER, system, doc)).toBe(system);
  });

  it('en container oprettet på komponentniveau hører til containerens system', () => {
    let doc = empty();
    doc = apply(doc, addElement(doc, SYSTEM, { id: 's', at: { x: 0, y: 0 }, exact: true }).command);
    doc = apply(
      doc,
      addElement(doc, CONTAINER, { id: 'c', at: { x: 0, y: 0 }, exact: true, scope: 's' }).command,
    );
    expect(ownerFor(CONTAINER, 'c', doc)).toBe('s');
    expect(ownerFor(COMPONENT, 's', doc)).toBeNull();
  });

  it('personer og systemer hører til systemkonteksten, også når de oprettes på et lavere niveau', () => {
    let doc = empty();
    doc = apply(doc, addElement(doc, SYSTEM, { id: 's', at: { x: 0, y: 0 }, exact: true }).command);
    const { command, nodeId } = addElement(doc, PERSON, {
      at: { x: 0, y: 0 },
      exact: true,
      scope: 's',
    });
    doc = apply(doc, command);
    expect(doc.nodes.find((n) => n.id === nodeId)?.data.owner).toBeUndefined();
  });

  it('en systemgrænse oprettes med ejeren, og enterprise-grænsen har ingen', () => {
    let doc = empty();
    doc = apply(doc, addElement(doc, SYSTEM, { id: 's', at: { x: 0, y: 0 }, exact: true }).command);
    const system = addElement(doc, BOUNDARY, {
      at: { x: 0, y: 0 },
      exact: true,
      scope: 's',
      boundaryKind: 'system',
    });
    doc = apply(doc, system.command);
    expect(doc.nodes.find((n) => n.id === system.nodeId)?.data).toMatchObject({
      owner: 's',
      kind: 'system',
    });
  });

  it('en person får standardikonet, og en ny node har en placering', () => {
    const { command, nodeId } = addElement(empty(), PERSON, { at: { x: 40, y: 40 }, exact: true });
    const doc = apply(empty(), command);
    const node = doc.nodes.find((n) => n.id === nodeId);
    expect(node?.data.icon).toBe('lucide:user');
    expect(node?.data.x).toBe(40);
  });
});

describe('C4-kommandoer: tekst og relationer', () => {
  let doc = empty();
  doc = apply(
    doc,
    addElement(doc, CONTAINER, { id: 'api', at: { x: 0, y: 0 }, exact: true }).command,
  );
  doc = apply(
    doc,
    addElement(doc, PERSON, { id: 'kunde', at: { x: 300, y: 0 }, exact: true }).command,
  );

  it('redigering med formularens JSON sætter navn, teknologi og beskrivelse', () => {
    const json = JSON.stringify({
      name: 'API',
      technology: 'ASP.NET Core',
      description: ['Første linje', 'Anden'],
    });
    const next = apply(doc, editElementText(doc, 'api', json));
    const node = need(next.nodes.find((n) => n.id === 'api'));
    expect(node.data).toMatchObject({ tech: 'ASP.NET Core', description: 'Første linje\nAnden' });
  });

  it('ren tekst læses som navn på første linje og beskrivelse derefter', () => {
    const next = apply(doc, editElementText(doc, 'api', 'Ordre-API\nTager ordrer'));
    const node = need(next.nodes.find((n) => n.id === 'api'));
    expect(node.text).toBe('Ordre-API');
    expect(node.data.description).toBe('Tager ordrer');
  });

  it('en tom redigering ændrer intet', () => {
    const name = need(doc.nodes.find((n) => n.id === 'api')).text;
    expect(editElementText(doc, 'api', JSON.stringify({ name }))).toBeNull();
  });

  it('en relation får etiketten med teknologien i [...]', () => {
    const made = connect(doc, 'kunde', 'api', 'c4.arrow');
    expect(made).not.toBeNull();
    const made2 = need(made);
    const next = apply(doc, made2.command);
    const edited = apply(
      next,
      setLinkText(next, made2.edgeId, JSON.stringify({ label: 'Bestiller', technology: 'HTTPS' })),
    );
    expect(edited.edges[0]?.data).toMatchObject({
      label: 'Bestiller [HTTPS]',
      technology: 'HTTPS',
    });
  });

  it('en grænse kan ikke forbindes', () => {
    const withBoundary = apply(
      doc,
      addElement(doc, BOUNDARY, { id: 'g', at: { x: 0, y: 0 }, exact: true }).command,
    );
    expect(connect(withBoundary, 'g', 'api', 'c4.arrow')).toBeNull();
  });
});

describe('C4-kommandoer: sletning, form og forklaring', () => {
  it('en grænse slettes uden sit indhold, som rykker op', () => {
    let doc = empty();
    doc = apply(
      doc,
      addElement(doc, BOUNDARY, { id: 'outer', at: { x: 0, y: 0 }, exact: true }).command,
    );
    doc = apply(
      doc,
      addElement(doc, BOUNDARY, { id: 'inner', at: { x: 0, y: 0 }, exact: true, zone: 'outer' })
        .command,
    );
    doc = apply(
      doc,
      addElement(doc, PERSON, { id: 'p', at: { x: 0, y: 0 }, exact: true, zone: 'inner' }).command,
    );
    const after = apply(doc, deleteC4Element(doc, 'inner'));
    expect(after.nodes.find((n) => n.id === 'p')?.data.zone).toBe('outer');
    expect(after.nodes.some((n) => n.id === 'inner')).toBe(false);
  });

  it('formen sættes kun på containere', () => {
    let doc = empty();
    doc = apply(
      doc,
      addElement(doc, CONTAINER, { id: 'db', at: { x: 0, y: 0 }, exact: true }).command,
    );
    doc = apply(doc, addElement(doc, PERSON, { id: 'p', at: { x: 0, y: 0 }, exact: true }).command);
    expect(setElementShape(doc, 'p', 'database')).toBeNull();
    const next = apply(doc, setElementShape(doc, 'db', 'database'));
    expect(next.nodes.find((n) => n.id === 'db')?.data.shape).toBe('database');
  });

  it('forklaringen slås til og fra i dokumentets standarder', () => {
    const doc = empty();
    const on = apply(doc, setLegend(doc, true));
    expect(on.styles['@document']).toMatchObject({ legend: true });
    expect(setLegend(on, true)).toBeNull();
    const off = apply(on, setLegend(on, false));
    expect(off.styles['@document']?.legend).toBeUndefined();
  });
});

describe('relationens tekst', () => {
  it('deler "beskrivelse [teknologi]" i en ren tekst op', () => {
    let doc = empty();
    doc = apply(doc, addElement(doc, PERSON, { id: 'a', at: { x: 0, y: 0 }, exact: true }).command);
    doc = apply(
      doc,
      addElement(doc, PERSON, { id: 'b', at: { x: 300, y: 0 }, exact: true }).command,
    );
    const made = connect(doc, 'a', 'b', ARROW);
    doc = apply(doc, made?.command ?? null);
    doc = apply(doc, setLinkText(doc, made?.edgeId ?? '', 'Bruger [HTTPS]'));
    const edge = doc.edges[0];
    expect(edge?.data.label).toBe('Bruger [HTTPS]');
    expect(edge?.data.technology).toBe('HTTPS');
  });
});
