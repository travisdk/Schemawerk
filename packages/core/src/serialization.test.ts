// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramType } from './diagram-type';
import { createDocument, CURRENT_SCHEMA_VERSION, type DiagramDocument } from './model';
import { createRegistry } from './registry';
import {
  FILE_EXTENSION,
  isLegacyFileName,
  OPENABLE_EXTENSIONS,
  parseDocument,
  serializeDocument,
} from './serialization';

function sampleDoc(): DiagramDocument {
  return {
    ...createDocument({
      id: 'doc1',
      diagramType: 'test',
      title: 'Prøve æøå',
      now: '2026-01-01T00:00:00.000Z',
      nodes: [
        {
          id: 'a',
          type: 't',
          text: 'Rod',
          data: { side: 'right', n: 2, deep: { list: [1, null] } },
        },
        { id: 'b', type: 't', text: 'Barn "citat"', data: {} },
      ],
      edges: [{ id: 'e', type: 'x', source: 'a', target: 'b', data: {} }],
    }),
    styles: { b: { color: 'teal' } },
  };
}

function parseRaw(raw: unknown) {
  return parseDocument(JSON.stringify(raw));
}

describe('serialisering', () => {
  it('gemmer og læser tabsfrit', () => {
    const doc = sampleDoc();
    const text = serializeDocument(doc);
    const parsed = parseDocument(text);
    expect(parsed).toEqual({ ok: true, document: doc });
    expect(JSON.parse(text).format).toBe('schemawerk');
    expect(JSON.parse(text).schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('afviser ugyldig JSON og fremmede filer', () => {
    const bad = parseDocument('{nope');
    expect(bad.ok).toBe(false);
    expect(parseRaw({ hello: 1 }).ok).toBe(false);
    expect(parseRaw([1, 2]).ok).toBe(false);
  });

  it('afviser nyere schemaVersion med en forklaring', () => {
    const raw = JSON.parse(serializeDocument(sampleDoc()));
    raw.schemaVersion = CURRENT_SCHEMA_VERSION + 1;
    const result = parseRaw(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]?.message).toMatch(/newer version/);
  });

  it('migrerer version 0 (uden styles og data) fra før omdøbningen', () => {
    const raw = {
      format: 'diagrammix',
      schemaVersion: 0,
      id: 'old',
      diagramType: 'test',
      metadata: { title: 'Gammel', createdAt: 'x', modifiedAt: 'y' },
      nodes: [{ id: 'a', type: 't', text: 'A' }],
      edges: [],
    };
    const result = parseRaw(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.migratedFrom).toBe(0);
      expect(result.document.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(result.document.nodes[0]?.data).toEqual({});
      expect(result.document.styles).toEqual({});
    }
  });

  it('læser en fil fra før omdøbningen (format "diagrammix", schemaVersion 1) og migrerer den', () => {
    const raw = JSON.parse(serializeDocument(sampleDoc()));
    raw.format = 'diagrammix';
    raw.schemaVersion = 1;
    const result = parseRaw(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.migratedFrom).toBe(1);
    expect(result.document.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(result.document.nodes).toEqual(sampleDoc().nodes);
    // Gemmes i det nye format.
    const saved = JSON.parse(serializeDocument(result.document));
    expect(saved).toMatchObject({ format: 'schemawerk', schemaVersion: CURRENT_SCHEMA_VERSION });
  });

  it('det gamle format-felt accepteres kun i de gamle versioner', () => {
    const raw = JSON.parse(serializeDocument(sampleDoc()));
    raw.format = 'diagrammix';
    raw.schemaVersion = 2;
    const result = parseRaw(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]?.message).toBe('Not a Schemawerk file');
  });

  it('endelser: .swerk gemmes, .diagrammix kan stadig åbnes', () => {
    expect(FILE_EXTENSION).toBe('swerk');
    expect(OPENABLE_EXTENSIONS).toEqual(['swerk', 'diagrammix']);
    expect(isLegacyFileName('Plan.DIAGRAMMIX')).toBe(true);
    expect(isLegacyFileName('Plan.swerk')).toBe(false);
    expect(isLegacyFileName(null)).toBe(false);
  });

  it('rapporterer forkerte felttyper med sti', () => {
    const raw = JSON.parse(serializeDocument(sampleDoc()));
    raw.nodes[1].text = 42;
    raw.edges[0].data = 'x';
    const result = parseRaw(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((e) => e.path)).toEqual(['nodes[1].text', 'edges[0].data']);
    }
  });

  it('finder strukturelle fejl: dubletter og hængende kanter', () => {
    const raw = JSON.parse(serializeDocument(sampleDoc()));
    raw.nodes.push({ id: 'a', type: 't', text: 'dublet', data: {} });
    raw.edges.push({ id: 'e2', type: 'x', source: 'a', target: 'ghost', data: {} });
    raw.styles.ghost = { color: 'red' };
    const result = parseRaw(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const messages = result.errors.map((e) => e.message).join('\n');
      expect(messages).toMatch(/Duplicate node id/);
      expect(messages).toMatch(/Unknown target node/);
      expect(messages).toMatch(/unknown element/);
    }
  });

  it('bruger diagramtypens validering via registret', () => {
    const type = {
      id: 'test',
      displayName: 'Test',
      validate: (doc: DiagramDocument) =>
        doc.nodes.length > 1 ? [{ path: 'nodes', message: 'For mange' }] : [],
    } as unknown as DiagramType;
    const registry = createRegistry([type]);
    const result = parseDocument(serializeDocument(sampleDoc()), { registry });
    expect(result).toEqual({ ok: false, errors: [{ path: 'nodes', message: 'For mange' }] });

    const other = { ...sampleDoc(), diagramType: 'ukendt' };
    const unknownType = parseDocument(serializeDocument(other), { registry });
    expect(unknownType.ok).toBe(false);
  });
});

describe('stilarter på dokumentniveau', () => {
  it('en stil under en @-nøgle (fx linjeføring for hele diagrammet) kan gemmes og åbnes', () => {
    const doc = createDocument({
      id: 'doc',
      diagramType: 'test',
      title: 'T',
      now: '2026-01-01T00:00:00.000Z',
      nodes: [{ id: 'a', type: 't', text: 'A', data: {} }],
    });
    const styled = { ...doc, styles: { '@document': { routing: 'orthogonal' } } };
    const parsed = parseDocument(serializeDocument(styled));
    expect(parsed.ok && parsed.document.styles).toEqual({ '@document': { routing: 'orthogonal' } });
    const unknown = parseDocument(
      serializeDocument({ ...doc, styles: { ghost: { color: 'red' } } }),
    );
    expect(unknown.ok).toBe(false);
  });
});
