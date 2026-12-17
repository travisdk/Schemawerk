// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { addElement } from './commands';
import { PROCESS_NODE, STORE_NODE } from './constants';
import { copiedStores } from './copies';
import { createDfdType } from './type';

const empty = () => createDfdType({}).createEmptyDocument();

function build(stores: { text: string; number?: number; inside?: boolean }[]) {
  let doc = empty();
  const add = (options: Parameters<typeof addElement>[1]) => {
    doc = addElement(doc, options).command.apply(doc).doc;
  };
  add({ id: 'p', type: PROCESS_NODE, parent: null, at: { x: 0, y: 0 } });
  stores.forEach(({ text, number, inside }, i) =>
    add({
      id: `s${i}`,
      type: STORE_NODE,
      parent: inside ? 'p' : null,
      text,
      ...(number ? { number } : {}),
      at: { x: i * 200, y: 200 },
    }),
  );
  return doc;
}

describe('kopier af datalagre', () => {
  it('markerer samme navn eller samme id på et niveau', () => {
    const byName = build([{ text: 'Ordrer' }, { text: ' ordrer ' }, { text: 'Varer' }]);
    expect([...copiedStores(byName, null)]).toEqual(['s0', 's1']);
    const byId = build([
      { text: 'Ordrer', number: 1 },
      { text: 'Gamle ordrer', number: 1 },
    ]);
    expect([...copiedStores(byId, null)]).toEqual(['s0', 's1']);
  });

  it('ser hvert niveau for sig', () => {
    const doc = build([{ text: 'Ordrer' }, { text: 'Ordrer', inside: true }]);
    expect(copiedStores(doc, null).size).toBe(0);
    expect(copiedStores(doc, 'p').size).toBe(0);
  });
});
