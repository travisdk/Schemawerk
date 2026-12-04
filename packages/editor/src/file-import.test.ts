// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { TextImport } from '@schemawerk/core';
import {
  candidatesFor,
  chooseTextImporter,
  extensionOf,
  importableExtensions,
} from './file-import';

function importer(
  id: string,
  extensions: string[],
  detect?: (text: string) => boolean,
): TextImport {
  return {
    id,
    label: id,
    extensions,
    detect,
    import: () => {
      throw new Error('not used');
    },
  };
}

const mermaid = importer('mermaid', ['mmd', 'md', 'txt'], (text) => text.startsWith('mindmap'));
const plantuml = importer('plantuml', ['puml', 'txt'], (text) => text.startsWith('@startuml'));
const markdown = importer('markdown', ['md', 'txt']);
const xmind = { ...importer('xmind', ['xmind']), binary: true };

describe('extensionOf', () => {
  it('returnerer endelsen i små bogstaver', () => {
    expect(extensionOf('Diagram.MMD')).toBe('mmd');
    expect(extensionOf('a.b.puml')).toBe('puml');
  });

  it('returnerer tom tekst uden endelse', () => {
    expect(extensionOf('README')).toBe('');
  });
});

describe('importableExtensions', () => {
  it('samler endelserne uden dubletter', () => {
    expect(importableExtensions([mermaid, plantuml, xmind])).toEqual([
      'mmd',
      'md',
      'txt',
      'puml',
      'xmind',
    ]);
  });
});

describe('candidatesFor', () => {
  it('giver ét format pr. id, også når det ligger i flere diagramtyper', () => {
    const list = [mermaid, mermaid, plantuml];
    expect(candidatesFor(list, 'mmd')).toEqual([mermaid]);
  });

  it('giver tomt for en endelse ingen kender', () => {
    expect(candidatesFor([mermaid, plantuml], 'pdf')).toEqual([]);
  });
});

describe('chooseTextImporter', () => {
  it('returnerer null uden kandidater', () => {
    expect(chooseTextImporter([], 'x')).toBeNull();
  });

  it('bruger den eneste kandidat uden at se på teksten', () => {
    expect(chooseTextImporter([plantuml], 'hvad som helst')).toEqual({
      kind: 'one',
      importer: plantuml,
    });
  });

  it('vælger den format der genkender teksten', () => {
    expect(chooseTextImporter([mermaid, plantuml], '@startuml\nA -> B\n@enduml')).toEqual({
      kind: 'one',
      importer: plantuml,
    });
  });

  it('beder om et valg når teksten ikke afgør det', () => {
    const choice = chooseTextImporter([mermaid, plantuml, markdown], 'A -> B');
    expect(choice).toEqual({ kind: 'choose', candidates: [mermaid, plantuml, markdown] });
  });

  it('beder om et valg når flere formater genkender teksten', () => {
    const both = [importer('a', ['txt'], () => true), importer('b', ['txt'], () => true)];
    const choice = chooseTextImporter(both, 'x');
    expect(choice?.kind).toBe('choose');
  });
});
