// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createDocument, createRegistry, type TextImport } from '@schemawerk/core';
import { importFromFile, type ImportFlow } from './file-import-actions';
import type { BinaryFile, FileFilter, PlatformServices } from './platform';
import { createEditorStore } from './store';
import { listType } from './test-type';
import type { EditorDiagramType } from './types';

const other: TextImport = {
  id: 'other',
  label: 'Anden',
  extensions: ['txt'],
  detect: (text) => text.startsWith('#'),
  import: () =>
    createDocument({
      id: 'o',
      diagramType: 'list',
      title: 'O',
      nodes: [{ id: 'o1', type: 'item', text: 'anden', data: {} }],
    }),
};

const binary: TextImport = {
  id: 'bin',
  label: 'Binær',
  extensions: ['bin'],
  binary: true,
  sheets: (bytes) => (bytes[0] === 2 ? ['Første', 'Andet'] : ['Kun ét']),
  import: () => {
    throw new Error('not used');
  },
  importBytes: (_bytes, { sheet }) =>
    createDocument({
      id: `bin-${sheet}`,
      diagramType: 'list',
      title: 'Binær',
      nodes: [{ id: 'b', type: 'item', text: `ark ${sheet}`, data: {} }],
    }),
};

const type: EditorDiagramType = {
  ...listType,
  textImports: [...(listType.textImports ?? []), other, binary],
};

function setup(file: BinaryFile | null, withApi = true) {
  const registry = createRegistry([type]);
  const store = createEditorStore({ registry });
  const flows: (ImportFlow | null)[] = [];
  const platform = {
    kind: 'test',
    openBinaryFile: withApi ? async (_filters: readonly FileFilter[]) => file : undefined,
  } as unknown as PlatformServices;
  const set = { setImportFlow: (flow: ImportFlow | null) => flows.push(flow) };
  return { store, platform, set, flows };
}

const bytesOf = (text: string) => new TextEncoder().encode(text);
const texts = (store: ReturnType<typeof createEditorStore>) =>
  store.getState().doc.nodes.map((n) => n.text);

describe('importFromFile', () => {
  it('melder fejl når platformen ikke kan åbne filer', async () => {
    const { store, platform, set, flows } = setup(null, false);
    expect(await importFromFile(store, platform, set)).toBe(false);
    expect(store.getState().notices.at(-1)?.kind).toBe('error');
    expect(flows).toEqual([]);
  });

  it('gør intet når brugeren fortryder filvalget', async () => {
    const { store, platform, set, flows } = setup(null);
    expect(await importFromFile(store, platform, set)).toBe(false);
    expect(flows).toEqual([]);
  });

  it('importerer en .bin-fil uden ark-valg direkte', async () => {
    const { store, platform, set, flows } = setup({
      name: 'a.bin',
      bytes: bytesOf('\u0001'),
    });
    expect(await importFromFile(store, platform, set)).toBe(true);
    expect(flows).toEqual([]);
    expect(texts(store)).toEqual(['ark 0']);
  });

  it('åbner ark-valget for en binær fil med flere ark', async () => {
    const file = { name: 'a.bin', bytes: bytesOf('\u0002') };
    const { store, platform, set, flows } = setup(file);
    expect(await importFromFile(store, platform, set)).toBe(true);
    expect(flows).toEqual([{ kind: 'binary', importer: binary, file }]);
    expect(texts(store)).toEqual(['Første']);
  });

  it('spørger om format når en .txt-fil ikke afgør det', async () => {
    const file = { name: 'noter.txt', bytes: bytesOf('ingen markører') };
    const { store, platform, set, flows } = setup(file);
    expect(await importFromFile(store, platform, set)).toBe(true);
    expect(flows).toHaveLength(1);
    expect(flows[0]).toMatchObject({ kind: 'choose', text: 'ingen markører' });
    expect(flows[0]?.kind === 'choose' && flows[0].candidates.map((c) => c.id)).toEqual([
      'plain',
      'other',
    ]);
  });

  it('importerer tekst direkte når teksten genkender ét format', async () => {
    const { store, platform, set, flows } = setup({
      name: 'noter.txt',
      bytes: bytesOf('# hej'),
    });
    expect(await importFromFile(store, platform, set)).toBe(true);
    expect(flows).toEqual([]);
    expect(texts(store)).toEqual(['anden']);
  });

  it('melder fejl for en endelse ingen importør kender', async () => {
    const { store, platform, set, flows } = setup({ name: 'billede.pdf', bytes: bytesOf('x') });
    expect(await importFromFile(store, platform, set)).toBe(false);
    expect(store.getState().notices.at(-1)?.message).toContain('billede.pdf');
    expect(flows).toEqual([]);
  });
});
