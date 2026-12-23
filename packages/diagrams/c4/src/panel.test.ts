// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  createHistory,
  execute,
  undo,
  type DiagramDocument,
  type PanelField,
} from '@schemawerk/core';
import { addElement, connect } from './commands';
import { ARROW, BOUNDARY, CONTAINER, PERSON, SYSTEM } from './constants';
import { derivedAt } from './derived';
import { layoutC4 } from './layout';
import { c4Panel } from './panel';
import { createEmptyDocument } from './type-parts';

/** Værdien, eller en fejl hvis den mangler. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler');
  return value;
}

/** En person, et system «s» med containeren «c» og relationen person → container. */
function sample(): DiagramDocument {
  let doc: DiagramDocument = { ...createEmptyDocument(), nodes: [] };
  for (const [type, id, x, scope] of [
    [PERSON, 'p', 0, null],
    [SYSTEM, 's', 400, null],
    [CONTAINER, 'c', 0, 's'],
  ] as const)
    doc = addElement(doc, type, { id, at: { x, y: 0 }, exact: true, scope }).command.apply(doc).doc;
  return must(connect(doc, 'p', 'c', ARROW, 'e')).command.apply(doc).doc;
}

const context = (doc: DiagramDocument, scope: string | null = null) => ({
  doc,
  layout: layoutC4(doc, { scope }),
  selection: null,
  scope,
});
const fields = (doc: DiagramDocument, ids: string[], scope: string | null = null) =>
  c4Panel.properties(context(doc, scope), ids);
const byId = (list: readonly PanelField[], id: string) => list.find((f) => f.id === id);
const node = (doc: DiagramDocument, id: string) => doc.nodes.find((n) => n.id === id);

function write(doc: DiagramDocument, field: PanelField | undefined, value: unknown) {
  if (!field || !('write' in field)) throw new Error('mangler feltet');
  const command = field.write(doc, value as never);
  if (!command) throw new Error('intet at skrive');
  return execute(doc, createHistory(), command);
}

const reasons = (scope: string | null) =>
  Object.fromEntries(
    c4Panel.palette.map((i) => [i.id, i.disabledReason?.(context(sample(), scope))]),
  );

describe('c4Panel', () => {
  it('gør det grå, der ikke hører til niveauet, og forklarer hvorfor', () => {
    expect(reasons(null)).toMatchObject({
      'c4.person': undefined,
      'c4.container': 'Containers are added inside a system',
      'c4.component': 'Components can only be added inside a container',
      'boundary-enterprise': undefined,
      'boundary-system': 'A system boundary belongs on the container level',
    });
    expect(reasons('s')).toMatchObject({
      'c4.container': undefined,
      'boundary-system': undefined,
      'boundary-enterprise': 'An enterprise boundary belongs on the system context level',
    });
    expect(reasons('c')['c4.component']).toBeUndefined();
  });

  it('har teknologi og form på containere, men ikke teknologi på personer', () => {
    const doc = sample();
    expect(fields(doc, ['p']).map((f) => f.id)).toEqual([
      'name',
      'description',
      'external',
      'icon',
      'color',
    ]);
    const list = fields(doc, ['c'], 's');
    expect(list.map((f) => f.id)).toContain('shape');
    const step = write(doc, byId(list, 'tech'), '.NET');
    expect(node(step.doc, 'c')?.data.tech).toBe('.NET');
    expect(node(must(undo(step.doc, step.history)).doc, 'c')?.data.tech).toBeUndefined();
  });

  it('skriver ekstern på alle markerede', () => {
    const doc = sample();
    const step = write(doc, byId(fields(doc, ['p', 's']), 'external'), true);
    expect(['p', 's'].map((id) => node(step.doc, id)?.data.external)).toEqual([true, true]);
  });

  it('samler beskrivelse og teknologi i relationens tekst', () => {
    const doc = sample();
    const first = write(doc, byId(fields(doc, ['e'], 's'), 'description'), 'Bestiller').doc;
    const second = write(first, byId(fields(first, ['e'], 's'), 'technology'), 'HTTPS').doc;
    expect(second.edges[0]?.data).toMatchObject({
      label: 'Bestiller [HTTPS]',
      technology: 'HTTPS',
    });
  });

  it('viser kilderne til en afledt relation med et link til niveauet og intet at redigere', () => {
    const doc = sample();
    const derived = must(derivedAt(doc, null)[0]);
    const [links, ...rest] = fields(doc, [derived.id]);
    expect(rest).toEqual([]);
    expect(links).toMatchObject({
      kind: 'links',
      items: [{ effect: { scope: 's', select: 'e' } }],
    });
  });

  it('har kun navn på grænser', () => {
    const added = addElement(sample(), BOUNDARY, { id: 'g', at: { x: 0, y: 0 }, exact: true });
    const doc = added.command.apply(sample()).doc;
    expect(fields(doc, ['g']).map((f) => f.id)).toEqual(['name']);
  });
});
