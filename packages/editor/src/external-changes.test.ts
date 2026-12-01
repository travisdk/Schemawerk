// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  createRegistry,
  serializeDocument,
  setNodeText,
  type DiagramDocument,
} from '@schemawerk/core';
import { applyExternalText } from './external-changes';
import type { PlatformServices } from './platform';
import { createEditorStore, isDirty } from './store';
import { listType } from './test-type';
import type { EditorRegistry } from './types';

const registry: EditorRegistry = createRegistry([listType]);

function platform(answer: boolean) {
  const asked: string[] = [];
  const services = {
    kind: 'test',
    confirm: async (message: string) => {
      asked.push(message);
      return answer;
    },
  } as unknown as PlatformServices;
  return { services, asked };
}

const edited = (doc: DiagramDocument, text: string) => setNodeText('first', text).apply(doc).doc;
const texts = (store: ReturnType<typeof createEditorStore>) =>
  store.getState().doc.nodes.map((n) => n.text);

describe('ændringer af den åbne fil udefra', () => {
  it('indlæses som ét undo-trin og regnes for gemt', async () => {
    const store = createEditorStore({ registry });
    const outside = edited(store.getState().doc, 'Fra AI');
    const { services, asked } = platform(true);
    await applyExternalText(store, services, serializeDocument(outside));
    expect(texts(store)).toEqual(['Fra AI']);
    expect(asked).toHaveLength(0);
    expect(isDirty(store.getState())).toBe(false);
    expect(store.getState().history.past).toHaveLength(1);
    expect(store.getState().notices.at(-1)?.kind).toBe('info');
    store.getState().undo();
    expect(texts(store)).toEqual(['Første']);
    expect(isDirty(store.getState())).toBe(true);
    store.getState().redo();
    expect(texts(store)).toEqual(['Fra AI']);
  });

  it('bevarer markeringen og læser ikke genindlæsning som nyt dokument', async () => {
    const store = createEditorStore({ registry });
    const loads = store.getState().loadCount;
    await applyExternalText(
      store,
      platform(true).services,
      serializeDocument(edited(store.getState().doc, 'X')),
    );
    expect(store.getState().selection).toBe('first');
    expect(store.getState().loadCount).toBe(loads);
  });

  it('spørger ved ugemte ændringer, og afvises spørgsmålet, bevares de', async () => {
    const store = createEditorStore({ registry });
    store.getState().dispatch({ command: setNodeText('first', 'Mit eget') });
    const outside = serializeDocument(
      edited(createEditorStore({ registry }).getState().doc, 'Udefra'),
    );
    const no = platform(false);
    await applyExternalText(store, no.services, outside);
    expect(no.asked).toHaveLength(1);
    expect(texts(store)).toEqual(['Mit eget']);
    const yes = platform(true);
    await applyExternalText(store, yes.services, outside);
    expect(texts(store)).toEqual(['Udefra']);
    store.getState().undo();
    expect(texts(store)).toEqual(['Mit eget']);
  });

  it('en ugyldig fil viser en fejl og ændrer intet', async () => {
    const store = createEditorStore({ registry });
    await applyExternalText(store, platform(true).services, '{ halv fil');
    expect(texts(store)).toEqual(['Første']);
    expect(store.getState().notices.at(-1)?.kind).toBe('error');
  });

  it('samme indhold giver intet undo-trin', async () => {
    const store = createEditorStore({ registry });
    await applyExternalText(
      store,
      platform(true).services,
      serializeDocument(store.getState().doc),
    );
    expect(store.getState().history.past).toHaveLength(0);
    expect(store.getState().notices).toHaveLength(0);
  });

  it('venter med at indlæse til en igangværende redigering er færdig', async () => {
    const store = createEditorStore({ registry });
    store.getState().startEdit('first');
    const pending = applyExternalText(
      store,
      platform(true).services,
      serializeDocument(edited(store.getState().doc, 'Udefra')),
    );
    await Promise.resolve();
    expect(texts(store)).toEqual(['Første']);
    store.getState().commitEdit('Første');
    await pending;
    expect(texts(store)).toEqual(['Udefra']);
  });
});
