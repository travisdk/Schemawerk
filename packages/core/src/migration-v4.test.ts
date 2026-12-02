// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from './model';
import { parseDocument, serializeDocument } from './serialization';

const v3 = (nodeData: Record<string, unknown>) =>
  JSON.stringify({
    format: 'schemawerk',
    schemaVersion: 3,
    id: 'd1',
    diagramType: 'mindmap',
    metadata: { title: 'T', createdAt: '2026-01-01T00:00:00Z', modifiedAt: '2026-01-01T00:00:00Z' },
    nodes: [{ id: 'n1', type: 'mindmap.root', text: 'Rod', data: nodeData }],
    edges: [],
    styles: {},
  });

describe('migrering til version 4 (ikoner og markører)', () => {
  it('en version 3-fil åbnes og får version 4; ugyldige ikoner og markører renses', () => {
    const result = parseDocument(
      v3({
        icons: ['lucide:rocket', 'bad', 'lucide:rocket'],
        markers: ['priority:3', 'priority:4', 'x:y'],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(result.document.nodes[0]?.data).toEqual({
      icons: ['lucide:rocket'],
      markers: ['priority:3'],
    });
  });

  it('en fil uden felterne får ingen nye felter', () => {
    const result = parseDocument(v3({}));
    expect(result.ok && result.document.nodes[0]?.data).toEqual({});
  });

  it('ikoner og markører overlever gem og åbn igen', () => {
    const result = parseDocument(v3({ icons: ['emoji:🚀'], markers: ['flag:blue'] }));
    if (!result.ok) throw new Error('forventede en gyldig fil');
    const again = parseDocument(serializeDocument(result.document));
    expect(again.ok && again.document.nodes[0]?.data).toEqual({
      icons: ['emoji:🚀'],
      markers: ['flag:blue'],
    });
  });
});
