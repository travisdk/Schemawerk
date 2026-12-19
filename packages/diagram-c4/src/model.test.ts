// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  type DiagramDocument,
  type DiagramNode,
  type JsonObject,
} from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { BOUNDARY, CONTAINER, COMPONENT, PERSON, SYSTEM } from './constants';
import {
  boundariesOf,
  canOpen,
  descriptionOf,
  edgeLevel,
  isExternal,
  ownerOf,
  shapeOf,
  techOf,
  visibleAt,
  zoneOf,
} from './model';

const node = (id: string, type: string, data: JsonObject = {}, text = id): DiagramNode => ({
  id,
  type,
  text,
  data,
});

const docWith = (nodes: DiagramNode[], edges: DiagramDocument['edges'] = []): DiagramDocument => ({
  ...createDocument({ id: 'd', diagramType: 'c4', title: 'T', now: '2026-01-01T00:00:00.000Z' }),
  nodes,
  edges,
});

/** Den værdi testen forventer; mangler den, fejler testen med det samme. */
function need<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler værdien');
  return value;
}

describe('C4-model: ejere og grænser', () => {
  it('læser teknologi, beskrivelse, ekstern og form fra data', () => {
    const n = node('a', CONTAINER, {
      tech: 'ASP.NET Core',
      description: 'Web',
      external: true,
      shape: 'database',
    });
    expect(techOf(n)).toBe('ASP.NET Core');
    expect(descriptionOf(n)).toBe('Web');
    expect(isExternal(n)).toBe(true);
    expect(shapeOf(n)).toBe('database');
  });

  it('falder tilbage til almindelig form ved en ukendt værdi', () => {
    expect(shapeOf(node('a', CONTAINER, { shape: 'hexagon' }))).toBe('box');
  });

  it('kun systemer der ikke er eksterne og containere kan åbnes', () => {
    expect(canOpen(node('s', SYSTEM))).toBe(true);
    expect(canOpen(node('s', SYSTEM, { external: true }))).toBe(false);
    expect(canOpen(node('c', CONTAINER))).toBe(true);
    expect(canOpen(node('p', PERSON))).toBe(false);
    expect(canOpen(node('k', COMPONENT))).toBe(false);
  });

  it('en kant hører til det niveau af sine elementer, der har en ejer', () => {
    const doc = docWith(
      [node('p', PERSON), node('c', CONTAINER, { owner: 's' }), node('s', SYSTEM)],
      [{ id: 'e', type: 'c4.arrow', source: 'p', target: 'c', data: {} }],
    );
    expect(edgeLevel(doc, need(doc.edges[0]))).toBe('s');
  });

  it('en grænse kan ligge i en anden, og kæden stopper ved en ring', () => {
    const doc = docWith([
      node('outer', BOUNDARY, { kind: 'enterprise' }),
      node('inner', BOUNDARY, { kind: 'enterprise', zone: 'outer' }),
      node('x', PERSON, { zone: 'inner' }),
      node('r1', BOUNDARY, { zone: 'r2' }),
      node('r2', BOUNDARY, { zone: 'r1' }),
    ]);
    expect(boundariesOf(doc, 'x')).toEqual(['inner', 'outer']);
    expect(boundariesOf(doc, 'r1')).toEqual(['r2']);
    expect(zoneOf(need(doc.nodes[2]))).toBe('inner');
    expect(ownerOf(doc.nodes[0])).toBeNull();
  });
});

describe('C4-model: hvad der vises på hvert niveau', () => {
  const doc = docWith(
    [
      node('kunde', PERSON),
      node('betaling', SYSTEM, { external: true }),
      node('webshop', SYSTEM),
      node('lager', SYSTEM),
      node('web', CONTAINER, { owner: 'webshop' }),
      node('db', CONTAINER, { owner: 'webshop', shape: 'database' }),
      node('api', CONTAINER, { owner: 'webshop' }),
      node('ctrl', COMPONENT, { owner: 'api' }),
      node('repo', COMPONENT, { owner: 'api' }),
      node('grænse', BOUNDARY, { kind: 'enterprise' }),
      node('sysgrænse', BOUNDARY, { kind: 'system', owner: 'webshop' }),
    ],
    [
      { id: 'e1', type: 'c4.arrow', source: 'kunde', target: 'web', data: {} },
      { id: 'e2', type: 'c4.arrow', source: 'ctrl', target: 'repo', data: {} },
    ],
  );

  it('systemkonteksten viser personer, systemer og virksomhedsgrænsen, ikke containere', () => {
    const shown = visibleAt(doc, null);
    expect([...shown].sort()).toEqual(['betaling', 'grænse', 'kunde', 'lager', 'webshop']);
  });

  it('containerniveauet viser containerne i systemet og de andre systemer, ikke systemet selv', () => {
    const shown = visibleAt(doc, 'webshop');
    expect(shown.has('webshop')).toBe(false);
    for (const id of ['web', 'db', 'api', 'sysgrænse', 'kunde', 'betaling', 'lager'])
      expect(shown.has(id)).toBe(true);
    expect(shown.has('ctrl')).toBe(false);
    expect(shown.has('grænse')).toBe(false);
  });

  it('komponentniveauet viser komponenterne i containeren og søskende-containere', () => {
    const shown = visibleAt(doc, 'api');
    for (const id of ['ctrl', 'repo', 'web', 'db']) expect(shown.has(id)).toBe(true);
    expect(shown.has('api')).toBe(false);
    expect(shown.has('webshop')).toBe(false);
    expect(shown.has('kunde')).toBe(true);
  });
});
