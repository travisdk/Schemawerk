// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { TextImport } from '@schemawerk/core';
import { resolveTextImporter } from './file-actions';
import type { EditorRegistry } from './types';

/**
 * Editoren kender ikke diagrampakkerne, så importørerne her er stand-ins med de samme genkendelsesregler
 * som mind map-formaterne. Selve reglerne testes i diagram-mindmap.
 */
const importer = (id: string, detect?: (text: string) => boolean): TextImport => ({
  id,
  label: id,
  extensions: [],
  detect,
  import: () => ({ document: {} as never, warnings: [] }),
});

const registry = {
  types: [
    {
      id: 'mindmap',
      textImports: [
        importer('markdown'),
        importer('freemind', (t) => /<map[\s>]/.test(t) && /<node[\s>]/.test(t)),
        importer('opml', (t) => /<opml[\s>]/.test(t)),
        importer('mermaid-mindmap', (t) => t.trim().split('\n')[0]?.trim() === 'mindmap'),
        importer('plantuml-mindmap', (t) => t.trim().split('\n')[0]?.trim() === '@startmindmap'),
      ],
    },
  ],
} as unknown as EditorRegistry;

describe('automatisk genkendelse af indsat tekst', () => {
  it('Mermaid- og PlantUML-mindmap vælges, selv når Markdown er valgt', () => {
    expect(resolveTextImporter(registry, 'markdown', 'mindmap\n  root\n    A')?.importer.id).toBe(
      'mermaid-mindmap',
    );
    expect(
      resolveTextImporter(registry, 'markdown', '@startmindmap\n* R\n@endmindmap')?.importer.id,
    ).toBe('plantuml-mindmap');
  });

  it('FreeMind og OPML genkendes ud fra indholdet', () => {
    expect(
      resolveTextImporter(
        registry,
        'markdown',
        '<map version="freeplane 1.12"><node TEXT="R"/></map>',
      )?.importer.id,
    ).toBe('freemind');
    expect(
      resolveTextImporter(registry, 'markdown', '<opml version="2.0"><body/></opml>')?.importer.id,
    ).toBe('opml');
  });

  it('almindelig Markdown bliver ved det valgte format, og genkendes ikke som noget andet', () => {
    const r = resolveTextImporter(registry, 'markdown', '# Emne\n- Gren');
    expect(r?.importer.id).toBe('markdown');
    expect(r?.detected).toBe(false);
  });

  it('et ukendt valg giver null', () => {
    expect(resolveTextImporter(registry, 'findes-ikke', 'tekst')).toBeNull();
  });
});
