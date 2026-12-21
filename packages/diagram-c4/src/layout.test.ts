// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  type DiagramDocument,
  type DiagramNode,
  type JsonObject,
} from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { BOUNDARY, CONTAINER, PERSON, SYSTEM } from './constants';
import { LEGEND_ID, layoutC4 } from './layout';
import { setLegend } from './legend';

const node = (id: string, type: string, data: JsonObject = {}, text = id): DiagramNode => ({
  id,
  type,
  text,
  data,
});

const apply = (doc: DiagramDocument, command: ReturnType<typeof setLegend>) =>
  command ? command.apply(doc).doc : doc;

const sample = (): DiagramDocument => ({
  ...createDocument({ id: 'd', diagramType: 'c4', title: 'T', now: '2026-01-01T00:00:00.000Z' }),
  nodes: [
    node('kunde', PERSON, { x: 0, y: 0 }),
    node('webshop', SYSTEM, { x: 300, y: 0 }),
    node('betaling', SYSTEM, { x: 300, y: 300, external: true }),
    node('web', CONTAINER, { owner: 'webshop', x: 300, y: 0, zone: 'sys' }),
    node('api', CONTAINER, { owner: 'webshop', x: 300, y: 200, zone: 'sys' }),
    node('sys', BOUNDARY, { kind: 'system', owner: 'webshop', x: 0, y: 0 }),
  ],
  edges: [
    { id: 'e1', type: 'c4.arrow', source: 'kunde', target: 'web', data: {} },
    { id: 'e2', type: 'c4.arrow', source: 'api', target: 'betaling', data: {} },
  ],
});

/** Den værdi testen forventer; mangler den, fejler testen med det samme. */
function need<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler værdien');
  return value;
}

describe('C4-layout', () => {
  it('en grænse omslutter sit indhold med luft og en titel', () => {
    const layout = layoutC4(sample(), { scope: 'webshop' });
    const frame = need(layout.nodes.get('sys'));
    const web = need(layout.nodes.get('web'));
    const api = need(layout.nodes.get('api'));
    expect(frame.x).toBeLessThan(Math.min(web.x, api.x));
    expect(frame.y).toBeLessThan(Math.min(web.y, api.y));
    expect(frame.x + frame.width).toBeGreaterThan(Math.max(web.x + web.width, api.x + api.width));
    expect(frame.y + frame.height).toBeGreaterThan(
      Math.max(web.y + web.height, api.y + api.height),
    );
  });

  it('en kant vises kun, når begge ender vises på niveauet', () => {
    const contextEdges = layoutC4(sample(), { scope: null }).edges;
    // Ingen direkte relationer på konteksten; kun de afledte.
    expect([...contextEdges.keys()].every((id) => id.startsWith('derived:'))).toBe(true);
    const containerEdges = layoutC4(sample(), { scope: 'webshop' }).edges;
    expect([...containerEdges.keys()].sort()).toEqual(['e1', 'e2']);
  });

  it('forklaringen vises kun når den er slået til, og viser de typer der findes på niveauet', () => {
    const off = layoutC4(sample(), { scope: 'webshop' });
    expect(off.nodes.has(LEGEND_ID)).toBe(false);
    const on = layoutC4(apply(sample(), setLegend(sample(), true)), { scope: 'webshop' });
    const legend = on.nodes.get(LEGEND_ID);
    expect(legend).toBeDefined();
    const items = (legend?.data as { items: { kind: string; external: boolean }[] }).items;
    expect(items.map((i) => `${i.kind}${i.external ? '-ext' : ''}`)).toEqual([
      'person',
      'system-ext',
      'container',
    ]);
  });

  it('et element ligger der, det er gemt, og et navn der ændres, gør boksen bredere eller højere', () => {
    const base = need(layoutC4(sample(), { scope: null }).nodes.get('webshop'));
    expect(base.x).toBe(300);
    const longer = sample();
    const renamed = {
      ...longer,
      nodes: longer.nodes.map((n) =>
        n.id === 'webshop' ? { ...n, text: 'En meget lang webshop med et langt navn' } : n,
      ),
    };
    const wide = need(layoutC4(renamed, { scope: null }).nodes.get('webshop'));
    expect(wide.width).toBeGreaterThanOrEqual(base.width);
  });
});
