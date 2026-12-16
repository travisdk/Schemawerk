// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { addElement } from './ops/elements';
import { workspaceOf } from './ops/context';
import { typeById } from './types';

describe('dataflowdiagram fra kommandolinjen', () => {
  it('lægger et element i underdiagrammet for den angivne forælder', () => {
    const doc = typeById('dfd').createEmptyDocument();
    const system = doc.nodes[0]?.id ?? '';
    const made = addElement(workspaceOf(doc), { kind: 'process', parent: system, text: 'Ordre' });
    const node = made.doc.nodes.find((n) => n.id === made.id);
    expect(node).toMatchObject({ text: 'Ordre', data: { parent: system, number: 1 } });
  });
});
