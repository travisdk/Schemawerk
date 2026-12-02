// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createDocument, type DiagramDocument } from '@schemawerk/core';
import { decorCommandFor } from './decor-ops';

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a value');
  return value;
}

function docWith(nodes: { id: string; markers?: string[]; icons?: string[] }[]): DiagramDocument {
  return createDocument({
    id: 'doc-1',
    diagramType: 'mindmap',
    title: 'Test',
    nodes: nodes.map((n) => ({
      id: n.id,
      type: 'mindmap.topic',
      text: n.id,
      data: {
        ...(n.markers ? { markers: n.markers } : {}),
        ...(n.icons ? { icons: n.icons } : {}),
      },
    })),
    edges: [],
  });
}

const markersOf = (doc: DiagramDocument, id: string) =>
  doc.nodes.find((n) => n.id === id)?.data.markers;

describe('decorCommandFor', () => {
  it('sætter en markør på alle markerede elementer', () => {
    const doc = docWith([{ id: 'a' }, { id: 'b' }]);
    const command = decorCommandFor(doc, ['a', 'b'], { kind: 'marker', markerId: 'face:happy' });
    const after = must(command).apply(doc).doc;
    expect(markersOf(after, 'a')).toEqual(['face:happy']);
    expect(markersOf(after, 'b')).toEqual(['face:happy']);
  });

  it('cycle tager værdien fra det første element og sætter den næste på alle', () => {
    const doc = docWith([
      { id: 'a', markers: ['priority:3'] },
      { id: 'b', markers: ['priority:8'] },
    ]);
    const command = decorCommandFor(doc, ['a', 'b'], { kind: 'cycle', category: 'priority' });
    const after = must(command).apply(doc).doc;
    expect(markersOf(after, 'a')).toEqual(['priority:4']);
    expect(markersOf(after, 'b')).toEqual(['priority:4']);
  });

  it('clearAll fjerner både ikoner og markører', () => {
    const doc = docWith([{ id: 'a', markers: ['status:yes'], icons: ['lucide:star'] }]);
    const after = must(decorCommandFor(doc, ['a'], { kind: 'clearAll' })).apply(doc).doc;
    expect(after.nodes[0]?.data.markers).toBeUndefined();
    expect(after.nodes[0]?.data.icons).toBeUndefined();
  });

  it('returnerer null når der intet er at ændre', () => {
    const doc = docWith([{ id: 'a' }]);
    expect(decorCommandFor(doc, ['a'], { kind: 'clearCategory', category: 'flag' })).toBeNull();
    expect(decorCommandFor(doc, ['a'], { kind: 'clearIcons' })).toBeNull();
  });
});
