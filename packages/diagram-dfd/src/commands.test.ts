// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { connectFlow, deleteDfdElement, renameFlow } from './commands';
import { nested, found } from './test-utils';

const ids = (items: readonly { id: string }[]) => items.map((i) => i.id);

describe('kommandoer', () => {
  it('forbinder ikke på tværs af niveauer eller til sig selv', () => {
    const doc = nested();
    expect(connectFlow(doc, 'kunde', 'a', null)).toBeNull();
    expect(connectFlow(doc, 'a', 'a', 'sys')).toBeNull();
    expect(connectFlow(doc, 'port:ind', 'kunde', 'sys')).toBeNull();
  });

  it('vender en strøm fra kanten efter forælderens retning', () => {
    const doc = nested();
    const made = found(connectFlow(doc, 'port:ud', 'b', 'sys', { id: 'n' }));
    const edge = made.command.apply(doc).doc.edges.find((e) => e.id === 'n');
    expect(edge).toMatchObject({ source: 'b', target: 'kunde' });
  });

  it('sletter en proces med underdiagram og alle dens strømme', () => {
    const doc = nested();
    const after = found(deleteDfdElement(doc, 'sys')).apply(doc).doc;
    expect(ids(after.nodes)).toEqual(['kunde']);
    expect(after.edges).toEqual([]);
  });

  it('sletter de viderførte strømme sammen med forælderens', () => {
    const doc = nested();
    const after = found(deleteDfdElement(doc, 'ind')).apply(doc).doc;
    expect(ids(after.edges)).toEqual(['ud', 'gem', 'læs']);
    expect(ids(after.nodes)).toEqual(ids(doc.nodes));
  });

  it('omdøber de viderførte strømme med samme navn', () => {
    const doc = nested();
    // Underdiagrammets strøm har sit eget navn «ind-a»; giv den først forælderens.
    const same = found(renameFlow(doc, 'ind-a', 'ind')).apply(doc).doc;
    const after = found(renameFlow(same, 'ind', 'ordre')).apply(same).doc;
    expect(after.edges.filter((e) => e.data.label === 'ordre').map((e) => e.id)).toEqual([
      'ind',
      'ind-a',
    ]);
  });
});
