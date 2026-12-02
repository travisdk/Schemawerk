// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  createRegistry,
  handleKey,
  removeNode,
  serializeDocument,
} from '@schemawerk/core';
import { exportDocument } from './export-actions';
import { goHome, importText, newDocument, openDocument, saveDocument } from './file-actions';
import type { ExportRequest, FileFilter, PlatformServices, SaveRequest } from './platform';
import { createEditorStore, isDirty, selectedIds } from './store';
import { listType } from './test-type';
import type { EditorRegistry } from './types';

const registry: EditorRegistry = createRegistry([listType]);

function press(store: ReturnType<typeof createEditorStore>, key: string) {
  const state = store.getState();
  return state.dispatch(
    handleKey(state.type, state.context(), { key, shift: false, mod: false, alt: false }),
  );
}

const texts = (store: ReturnType<typeof createEditorStore>) =>
  store.getState().doc.nodes.map((n) => n.text);

describe('editor-store', () => {
  it('starter med diagramtypens tomme dokument og standardmarkering', () => {
    const store = createEditorStore({ registry });
    expect(texts(store)).toEqual(['Første']);
    expect(store.getState().selection).toBe('first');
    expect(isDirty(store.getState())).toBe(false);
  });

  it('velkomstskærmen er slået fra som standard og forsvinder når et dokument indlæses', () => {
    expect(createEditorStore({ registry }).getState().welcome).toBe(false);
    const store = createEditorStore({ registry, welcome: true });
    expect(store.getState().welcome).toBe(true);
    store.getState().loadDocument(listType.createEmptyDocument());
    expect(store.getState().welcome).toBe(false);
  });

  it('en ny node der redigeres og bekræftes er ét undo-trin', () => {
    const store = createEditorStore({ registry });
    press(store, 'Enter');
    expect(store.getState().editing?.fresh).toBe(true);
    store.getState().commitEdit('Anden');
    expect(texts(store)).toEqual(['Første', 'Anden']);
    expect(store.getState().history.past).toHaveLength(1);
    store.getState().undo();
    expect(texts(store)).toEqual(['Første']);
    expect(store.getState().selection).toBe('first');
    store.getState().redo();
    expect(texts(store)).toEqual(['Første', 'Anden']);
    expect(store.getState().selection).toBe(store.getState().doc.nodes[1]?.id);
  });

  it('afbrudt redigering af en ny node fjerner den uden spor i historikken', () => {
    const store = createEditorStore({ registry });
    press(store, 'Enter');
    store.getState().cancelEdit();
    expect(texts(store)).toEqual(['Første']);
    expect(store.getState().history.past).toHaveLength(0);
    expect(store.getState().history.future).toHaveLength(0);
  });

  it('redigering af eksisterende tekst kan fortrydes, og uændret tekst giver intet trin', () => {
    const store = createEditorStore({ registry });
    store.getState().startEdit('first');
    store.getState().commitEdit('Første');
    expect(store.getState().history.past).toHaveLength(0);
    store.getState().startEdit('first', 'X');
    expect(store.getState().editing).toEqual({ nodeId: 'first', fresh: false, initialText: 'X' });
    store.getState().commitEdit('Xylofon');
    expect(texts(store)).toEqual(['Xylofon']);
    expect(isDirty(store.getState())).toBe(true);
    store.getState().undo();
    expect(texts(store)).toEqual(['Første']);
    expect(isDirty(store.getState())).toBe(false);
  });

  it('melder fejl i stedet for at kaste, hvis en kommando fejler', () => {
    const store = createEditorStore({ registry });
    const ok = store.getState().dispatch({
      command: {
        label: 'Fejl',
        apply: () => {
          throw new Error('bum');
        },
      },
    });
    expect(ok).toBe(false);
    expect(store.getState().notices.at(-1)).toMatchObject({ kind: 'error' });
  });

  it('loadDocument nulstiller historik og markerer gemt tilstand', () => {
    const store = createEditorStore({ registry });
    press(store, 'Enter');
    store.getState().commitEdit('Anden');
    const fresh = listType.createEmptyDocument({ id: 'ny' });
    store.getState().loadDocument(fresh, { name: 'a.swerk', ref: 'ref' });
    expect(store.getState().history.past).toHaveLength(0);
    expect(store.getState().fileName).toBe('a.swerk');
    expect(isDirty(store.getState())).toBe(false);
    expect(store.getState().loadCount).toBe(1);
  });
});

interface FakePlatform extends PlatformServices {
  saved: SaveRequest[];
  exported: ExportRequest[];
  nextOpen: { name: string; text: string } | null;
  confirmAnswer: boolean;
  confirms: number;
  openFilters: (readonly FileFilter[])[];
}

function fakePlatform(): FakePlatform {
  const platform: FakePlatform = {
    kind: 'test',
    saved: [],
    exported: [],
    nextOpen: null,
    confirmAnswer: true,
    confirms: 0,
    openFilters: [],
    async openTextFile(filters) {
      platform.openFilters.push(filters);
      return platform.nextOpen
        ? { ...platform.nextOpen, ref: `path/${platform.nextOpen.name}` }
        : null;
    },
    async saveTextFile(request) {
      platform.saved.push(request);
      return { name: request.ref ? 'samme.swerk' : request.suggestedName, ref: 'path/x' };
    },
    async exportFile(request) {
      platform.exported.push(request);
      return true;
    },
    async confirm() {
      platform.confirms++;
      return platform.confirmAnswer;
    },
  };
  return platform;
}

describe('filhandlinger via PlatformServices', () => {
  it('Gem viser dialog første gang og skriver derefter til samme reference', async () => {
    const store = createEditorStore({ registry });
    const platform = fakePlatform();
    expect(await saveDocument(store, platform, false)).toBe(true);
    expect(platform.saved[0]?.ref).toBeNull();
    expect(platform.saved[0]?.suggestedName).toBe('Liste.swerk');
    expect(await saveDocument(store, platform, false)).toBe(true);
    expect(platform.saved[1]?.ref).toBe('path/x');
    expect(await saveDocument(store, platform, true)).toBe(true);
    expect(platform.saved[2]?.ref).toBeNull();
    expect(JSON.parse(platform.saved[0]?.text ?? '{}').format).toBe('schemawerk');
    expect(isDirty(store.getState())).toBe(false);
  });

  it('Åbn indlæser og validerer, og afviser ugyldige filer med en besked', async () => {
    const store = createEditorStore({ registry });
    const platform = fakePlatform();
    const doc = {
      ...listType.createEmptyDocument({ id: 'x' }),
      nodes: [{ id: 'a', type: 'item', text: 'Fra fil', data: {} }],
    };
    platform.nextOpen = { name: 'fil.swerk', text: serializeDocument(doc) };
    expect(await openDocument(store, platform)).toBe(true);
    expect(texts(store)).toEqual(['Fra fil']);
    expect(store.getState().fileName).toBe('fil.swerk');

    platform.nextOpen = {
      name: 'dårlig.swerk',
      text: serializeDocument({ ...doc, nodes: [{ id: 'a', type: 'andet', text: '', data: {} }] }),
    };
    expect(await openDocument(store, platform)).toBe(false);
    expect(store.getState().notices.at(-1)?.message).toMatch(/Kun items/);
    expect(texts(store)).toEqual(['Fra fil']);
  });

  it('en .diagrammix-fil fra før omdøbningen åbnes og gemmes som ny .swerk-fil', async () => {
    const store = createEditorStore({ registry });
    const platform = fakePlatform();
    const doc = {
      ...listType.createEmptyDocument({ id: 'x' }),
      nodes: [{ id: 'a', type: 'item', text: 'Gammel', data: {} }],
    };
    const old = JSON.parse(serializeDocument(doc));
    old.format = 'diagrammix';
    old.schemaVersion = 1;
    platform.nextOpen = { name: 'plan.diagrammix', text: JSON.stringify(old) };
    expect(await openDocument(store, platform)).toBe(true);
    expect(platform.openFilters.at(-1)?.[0]?.extensions).toEqual(['swerk', 'diagrammix']);
    expect(texts(store)).toEqual(['Gammel']);
    expect(store.getState().fileName).toBe('plan.diagrammix');

    // Gem overskriver ikke den gamle fil: dialog med .swerk og det nye format.
    expect(await saveDocument(store, platform, false)).toBe(true);
    const saved = platform.saved.at(-1);
    expect(saved?.ref).toBeNull();
    expect(saved?.near).toBe('path/plan.diagrammix');
    expect(saved?.suggestedName).toBe('plan.swerk');
    expect(saved?.filters[0]?.extensions).toEqual(['swerk']);
    expect(JSON.parse(saved?.text ?? '{}')).toMatchObject({
      format: 'schemawerk',
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
    expect(store.getState().fileName).toBe('plan.swerk');
    expect(store.getState().notices.at(-1)?.message).toMatch(/new format as plan\.swerk/);
    // Derefter gemmes der direkte i den nye fil.
    expect(await saveDocument(store, platform, false)).toBe(true);
    expect(platform.saved.at(-1)?.ref).toBe('path/x');
  });

  it('en fejl fra platformen som ren tekst vises med teksten', async () => {
    const store = createEditorStore({ registry });
    const platform = fakePlatform();
    platform.saveTextFile = () => Promise.reject('forbidden path: /x');
    expect(await saveDocument(store, platform, true)).toBe(false);
    expect(store.getState().notices.at(-1)?.message).toBe('Could not save: forbidden path: /x');
  });

  it('spørger før ugemte ændringer kasseres og respekterer svaret', async () => {
    const store = createEditorStore({ registry });
    const platform = fakePlatform();
    expect(await newDocument(store, platform)).toBe(true);
    expect(platform.confirms).toBe(0);
    store.getState().startEdit('first');
    store.getState().commitEdit('Ændret');
    platform.confirmAnswer = false;
    expect(await newDocument(store, platform)).toBe(false);
    expect(texts(store)).toEqual(['Ændret']);
    platform.confirmAnswer = true;
    expect(await newDocument(store, platform)).toBe(true);
    expect(texts(store)).toEqual(['Første']);
    expect(platform.confirms).toBe(2);
  });

  it('Startside spørger ved ugemte ændringer og lukker dokumentet', async () => {
    const store = createEditorStore({ registry });
    const platform = fakePlatform();
    store.getState().startEdit('first');
    store.getState().commitEdit('Ændret');
    platform.confirmAnswer = false;
    expect(await goHome(store, platform)).toBe(false);
    expect(store.getState().welcome).toBe(false);
    expect(texts(store)).toEqual(['Ændret']);

    platform.confirmAnswer = true;
    expect(await goHome(store, platform)).toBe(true);
    expect(platform.confirms).toBe(2);
    const state = store.getState();
    expect(state.welcome).toBe(true);
    expect(state.fileName).toBeNull();
    expect(state.history.past).toHaveLength(0);
    expect(isDirty(state)).toBe(false);

    // Et nyt valg på velkomstskærmen spørger ikke igen.
    expect(await newDocument(store, platform)).toBe(true);
    expect(platform.confirms).toBe(2);
    expect(store.getState().welcome).toBe(false);
    expect(texts(store)).toEqual(['Første']);
  });

  it('Startside uden ændringer spørger ikke', async () => {
    const store = createEditorStore({ registry });
    const platform = fakePlatform();
    expect(await goHome(store, platform)).toBe(true);
    expect(platform.confirms).toBe(0);
    expect(store.getState().welcome).toBe(true);
  });

  it('eksporterer tekst via diagramtypens eksportør og importerer som nyt ugemt dokument', async () => {
    const store = createEditorStore({ registry });
    const platform = fakePlatform();
    expect(await exportDocument(store, platform, 'text:plain')).toBe(true);
    expect(platform.exported[0]).toMatchObject({ data: 'Første', suggestedName: 'Liste.txt' });
    expect(await exportDocument(store, platform, 'svg')).toBe(false);

    expect(await importText(store, platform, 'en\nto', 'plain')).toBe(true);
    expect(texts(store)).toEqual(['en', 'to']);
    expect(isDirty(store.getState())).toBe(true);
  });

  describe('flere markerede elementer', () => {
    const withThree = () => {
      const store = createEditorStore({ registry });
      for (const text of ['Anden', 'Tredje']) {
        press(store, 'Enter');
        store.getState().commitEdit(text);
      }
      const [a, b, c] = store.getState().doc.nodes.map((n) => n.id);
      return { store, a: a ?? '', b: b ?? '', c: c ?? '' };
    };

    it('Shift/Ctrl-klik tilføjer og fjerner; et almindeligt valg nulstiller', () => {
      const { store, a, b, c } = withThree();
      store.getState().select(a);
      store.getState().toggleSelect(c);
      expect(selectedIds(store.getState())).toEqual([a, c]);
      expect(store.getState().selection).toBe(c);
      store.getState().toggleSelect(b);
      expect(selectedIds(store.getState())).toEqual([a, c, b]);
      store.getState().toggleSelect(c);
      expect(selectedIds(store.getState())).toEqual([a, b]);
      store.getState().toggleSelect(a);
      expect(store.getState().multi).toEqual([]);
      expect(selectedIds(store.getState())).toEqual([b]);
      store.getState().selectMany([a, b, c]);
      store.getState().select(b);
      expect(selectedIds(store.getState())).toEqual([b]);
    });

    it('deleteElements sletter flere som ét undo-trin (standard: typens Delete-tast)', () => {
      const { store, a, c } = withThree();
      store.getState().selectMany([a, c]);
      const before = store.getState().history.past.length;
      expect(store.getState().deleteElements([a, c], 'Slet')).toBe(true);
      expect(texts(store)).toEqual(['Anden']);
      expect(store.getState().history.past.length).toBe(before + 1);
      expect(store.getState().multi).toEqual([]);
      store.getState().undo();
      expect(texts(store)).toEqual(['Første', 'Anden', 'Tredje']);
      store.getState().redo();
      expect(texts(store)).toEqual(['Anden']);
    });

    it('moveElements uden moveNode i typen gør intet', () => {
      const { store, a } = withThree();
      expect(store.getState().moveElements(new Map([[a, { x: 5, y: 5 }]]), 'Flyt')).toBe(false);
    });

    it('effekter kan markere flere (selectAlso), og slettede elementer forsvinder fra markeringen', () => {
      const { store, a, b, c } = withThree();
      store.getState().dispatch({ select: a, selectAlso: [b, c] });
      expect(selectedIds(store.getState())).toEqual([a, b, c]);
      store.getState().dispatch({ command: removeNode(c) });
      expect(selectedIds(store.getState())).toEqual([a, b]);
      store.getState().dispatch({ command: removeNode(b) });
      expect(store.getState().multi).toEqual([]);
      expect(store.getState().selection).toBe(a);
    });
  });
});
