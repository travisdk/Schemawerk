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
import { ARROW, BOTH, COMPONENT_NODE, PERSON_NODE, ZONE_NODE } from './constants';
import { layoutArchitecture } from './layout';
import { architecturePanel } from './panel';
import { createEmptyDocument } from './type-parts';

/** Værdien, eller en fejl hvis den mangler. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler');
  return value;
}

function sample(): DiagramDocument {
  let doc = createEmptyDocument();
  doc = { ...doc, nodes: [] };
  for (const [type, id, x] of [
    [COMPONENT_NODE, 'a', 0],
    [PERSON_NODE, 'p', 400],
    [ZONE_NODE, 'z', 800],
  ] as const)
    doc = addElement(doc, type, { id, at: { x, y: 0 }, exact: true }).command.apply(doc).doc;
  return must(connect(doc, 'a', 'p', ARROW, 'e')).command.apply(doc).doc;
}

const context = (doc: DiagramDocument) => ({
  doc,
  layout: layoutArchitecture(doc),
  selection: null,
});
const fields = (doc: DiagramDocument, ...ids: string[]) =>
  architecturePanel.properties(context(doc), ids);
const byId = (list: readonly PanelField[], id: string) => list.find((f) => f.id === id);
const node = (doc: DiagramDocument, id: string) => doc.nodes.find((n) => n.id === id);

function write(doc: DiagramDocument, field: PanelField | undefined, value: unknown) {
  if (!field || !('write' in field)) throw new Error('mangler feltet');
  const command = field.write(doc, value as never);
  if (!command) throw new Error('intet at skrive');
  return execute(doc, createHistory(), command);
}

describe('architecturePanel', () => {
  it('læser og skriver navn og beskrivelse, og fortryd virker', () => {
    const doc = sample();
    const list = fields(doc, 'a');
    expect(list.map((f) => f.id)).toEqual(['name', 'description', 'icon', 'color']);
    const step = write(doc, byId(list, 'description'), 'Første \n\n anden');
    expect(node(step.doc, 'a')?.data.description).toBe('Første\nanden');
    expect(node(must(undo(step.doc, step.history)).doc, 'a')?.data.description).toBeUndefined();
  });

  it('har navn og farve på zoner og fælles felter på tværs', () => {
    const doc = sample();
    expect(fields(doc, 'z').map((f) => f.id)).toEqual(['name', 'color']);
    const step = write(doc, byId(fields(doc, 'a', 'z'), 'color'), 'green');
    expect(['a', 'z'].map((id) => node(step.doc, id)?.data.color)).toEqual(['green', 'green']);
  });

  it('har tekst og retning på forbindelser', () => {
    const doc = sample();
    const list = fields(doc, 'e');
    expect(write(doc, byId(list, 'text'), 'HTTPS').doc.edges[0]?.data.label).toBe('HTTPS');
    expect(write(doc, byId(list, 'direction'), BOTH).doc.edges[0]?.type).toBe(BOTH);
  });

  it('lægger et element, der slippes i en zone, i zonen', () => {
    const doc = sample();
    const zone = must(layoutArchitecture(doc).nodes.get('z'));
    const at = { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 };
    const effect = must(must(architecturePanel.palette[0]).add(context(doc), at));
    const next = must(effect.command).apply(doc).doc;
    expect(node(next, must(effect.select))?.data.zone).toBe('z');
  });
});
