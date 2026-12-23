// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  createHistory,
  execute,
  undo,
  type DiagramDocument,
  type PanelField,
} from '@schemawerk/core';
import { addLane, addShape, connectFlow } from './commands';
import { createEmptyDocument } from './empty';
import { layoutFlowchart } from './layout';
import { flowchartPanel } from './panel';

/** Værdien, eller en fejl hvis den mangler. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler');
  return value;
}

function sample(): DiagramDocument {
  let doc = createEmptyDocument();
  for (const command of [
    addShape('process', 'A', { x: 0, y: 0 }, { id: 'a' }).command,
    addShape('decision', 'B', { x: 0, y: 200 }, { id: 'b' }).command,
  ])
    doc = command.apply(doc).doc;
  return must(connectFlow(doc, 'a', 'b', null, 'e')).command.apply(doc).doc;
}

const context = (doc: DiagramDocument, selected: string[] = []) => ({
  doc,
  layout: layoutFlowchart(doc),
  selection: selected.at(-1) ?? null,
  selected,
});

const fields = (doc: DiagramDocument, ...ids: string[]) =>
  flowchartPanel.properties(context(doc, ids), ids);

function write(doc: DiagramDocument, field: PanelField | undefined, value: unknown) {
  if (!field || !('write' in field)) throw new Error('mangler feltet');
  const command = field.write(doc, value as never);
  if (!command) throw new Error('intet at skrive');
  return execute(doc, createHistory(), command);
}

const byId = (list: readonly PanelField[], id: string) => list.find((f) => f.id === id);
const dataOf = (doc: DiagramDocument, id: string) => doc.nodes.find((n) => n.id === id)?.data;

describe('flowchartPanel', () => {
  it('har en figur pr. ISO 5807-symbol og en svømmebane på paletten', () => {
    const ids = flowchartPanel.palette.map((i) => i.id);
    expect(ids).toContain('decision');
    expect(ids).not.toContain('arrow');
    expect(ids.at(-1)).toBe('lane');
  });

  it('tilføjer en figur med midten i punktet og markerer den uden at åbne teksten', () => {
    const doc = sample();
    const item = must(flowchartPanel.palette.find((i) => i.id === 'document'));
    const effect = must(item.add(context(doc), { x: 400, y: 400 }));
    const next = must(effect.command).apply(doc).doc;
    const added = must(next.nodes.find((n) => n.id === effect.select));
    expect(added.data.shape).toBe('document');
    expect(effect.edit).toBeUndefined();
    const rect = must(layoutFlowchart(next).nodes.get(added.id));
    expect(Math.abs(rect.x + rect.width / 2 - 400)).toBeLessThanOrEqual(8);
  });

  it('lægger en figur, der slippes i en bane, i banen', () => {
    const doc = addLane('Salg', { x: 600, y: 0 }, 'l').command.apply(sample()).doc;
    const lane = must(layoutFlowchart(doc).nodes.get('l'));
    const at = { x: lane.x + lane.width / 2, y: lane.y + lane.height / 2 };
    const effect = must(must(flowchartPanel.palette[0]).add(context(doc), at));
    const next = must(effect.command).apply(doc).doc;
    expect(dataOf(next, must(effect.select))?.lane).toBe('l');
  });

  it('læser og skriver en figurs egenskaber, og fortryd virker', () => {
    const doc = sample();
    const list = fields(doc, 'a');
    expect(list.map((f) => f.id)).toEqual(['text', 'shape', 'color', 'icon']);
    const step = write(doc, byId(list, 'shape'), 'document');
    expect(dataOf(step.doc, 'a')?.shape).toBe('document');
    expect(dataOf(must(undo(step.doc, step.history)).doc, 'a')?.shape).toBe('process');
  });

  it('viser kun fælles felter for flere og ændrer dem alle', () => {
    const doc = sample();
    const list = fields(doc, 'a', 'b');
    expect(byId(list, 'shape')).toMatchObject({ value: undefined });
    const step = write(doc, byId(list, 'color'), 'red');
    expect(['a', 'b'].map((id) => dataOf(step.doc, id)?.color)).toEqual(['red', 'red']);
    expect(fields(doc, 'a', 'e')).toEqual([]);
  });

  it('har tekst på en pil og navn og retning på en bane', () => {
    const doc = addLane('Salg', { x: 600, y: 0 }, 'l').command.apply(sample()).doc;
    const arrow = write(doc, byId(fields(doc, 'e'), 'text'), 'Ja');
    expect(arrow.doc.edges.find((e) => e.id === 'e')?.data.label).toBe('Ja');
    const lane = fields(doc, 'l');
    expect(lane.map((f) => f.id)).toEqual(['name', 'direction']);
    const turned = write(doc, byId(lane, 'direction'), 'right');
    expect(fields(turned.doc, 'l')[1]).toMatchObject({ value: 'right' });
  });
});
