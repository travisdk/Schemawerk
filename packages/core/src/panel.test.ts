// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { setNodeData, type Command } from './commands';
import { createHistory, execute, redo, undo } from './history';
import { createDocument, type DiagramDocument } from './model';
import { commonFields, reverseEdge, type PanelField } from './panel';

const doc: DiagramDocument = {
  ...createDocument({ id: 'd', diagramType: 'test', title: 't' }),
  nodes: [
    { id: 'a', type: 'box', text: 'A', data: { colour: 'red', size: 1 } },
    { id: 'b', type: 'box', text: 'B', data: { colour: 'blue', size: 1 } },
  ],
  edges: [{ id: 'e', type: 'arrow', source: 'a', target: 'b', data: {} }],
};

const field = (id: string, key: 'colour' | 'size'): PanelField => ({
  kind: 'text',
  id: key,
  label: key,
  value: String(doc.nodes.find((n) => n.id === id)?.data[key]),
  write: (d, value) =>
    String(d.nodes.find((n) => n.id === id)?.data[key]) === value
      ? null
      : setNodeData(id, key, value),
});

const valueOf = (d: DiagramDocument, key: string) => d.nodes.map((n) => n.data[key]);

const write = (f: PanelField | undefined, value: string): Command => {
  if (!f || f.kind !== 'text') throw new Error('mangler feltet');
  const command = f.write(doc, value);
  if (!command) throw new Error('intet at skrive');
  return command;
};

describe('commonFields', () => {
  it('viser kun fælles felter; forskellige værdier giver et tomt felt', () => {
    const extra: PanelField = { kind: 'hint', id: 'hint', text: 'x' };
    const fields = commonFields([
      [field('a', 'colour'), field('a', 'size'), extra],
      [field('b', 'colour'), extra],
    ]);
    expect(fields.map((f) => [f.id, 'value' in f && f.value])).toEqual([['colour', undefined]]);
    const same = commonFields([[field('a', 'size')], [field('b', 'size')]]);
    expect(same.map((f) => 'value' in f && f.value)).toEqual(['1']);
  });

  it('skriver på alle markerede som ét fortryd-trin, der kan gentages', () => {
    const [colour] = commonFields([[field('a', 'colour')], [field('b', 'colour')]]);
    const changed = execute(doc, createHistory(), write(colour, 'green'));
    expect(valueOf(changed.doc, 'colour')).toEqual(['green', 'green']);
    expect(changed.history.past).toHaveLength(1);
    const back = undo(changed.doc, changed.history);
    expect(back && valueOf(back.doc, 'colour')).toEqual(['red', 'blue']);
    const again = back && redo(back.doc, back.history);
    expect(again && valueOf(again.doc, 'colour')).toEqual(['green', 'green']);
  });

  it('giver ingen kommando, når intet ændrer sig', () => {
    const [size] = commonFields([[field('a', 'size')], [field('b', 'size')]]);
    expect(size && size.kind === 'text' && size.write(doc, '1')).toBeNull();
  });
});

describe('reverseEdge', () => {
  it('bytter enderne og kan fortrydes', () => {
    const command = reverseEdge(doc, 'e', 'Vend');
    const step = command && execute(doc, createHistory(), command);
    expect(step?.doc.edges).toEqual([{ ...doc.edges[0], source: 'b', target: 'a' }]);
    expect(step && undo(step.doc, step.history)?.doc.edges).toEqual(doc.edges);
    expect(reverseEdge(doc, 'findes ikke', 'Vend')).toBeNull();
  });
});
