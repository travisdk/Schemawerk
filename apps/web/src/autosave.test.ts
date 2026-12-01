// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRegistry, serializeDocument } from '@schemawerk/core';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import { IDBFactory } from 'fake-indexeddb';
import {
  AUTOSAVE_KEY,
  LEGACY_AUTOSAVE_KEY,
  createAutosaver,
  indexedDbBackend,
  loadAutosave,
  localStorageBackend,
  migrateLocalStorage,
  type AutosaveBackend,
} from './autosave';

/** Et lager i hukommelsen med samme API som localStorage. */
function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, String(value)),
    removeItem: (key: string) => void items.delete(key),
    has: (key: string) => items.has(key),
  };
}

/** En lagring i hukommelsen med samme form som IndexedDB-backend. */
function memoryBackend(
  initial: string | null = null,
  failWith?: Error,
): AutosaveBackend & { value: string | null } {
  const state = { value: initial };
  return {
    get value() {
      return state.value;
    },
    async get() {
      return state.value;
    },
    async set(value) {
      if (failWith) throw failWith;
      state.value = value;
    },
    async remove() {
      state.value = null;
    },
  };
}

const type = createMindMapType({});
const registry = createRegistry([type]);
const doc = type.createEmptyDocument({
  id: 'doc1',
  title: 'Test',
  now: '2026-01-01T00:00:00.000Z',
});

function record(fields: Record<string, unknown>): string {
  return JSON.stringify({ document: serializeDocument(doc), savedAt: 'x', ...fields });
}

describe('flytning fra localStorage', () => {
  it('flytter et autosave fra localStorage til lageret og rydder localStorage', async () => {
    const storage = memoryStorage({ [AUTOSAVE_KEY]: 'indhold' });
    const target = memoryBackend();
    await migrateLocalStorage(target, storage);
    expect(target.value).toBe('indhold');
    expect(storage.has(AUTOSAVE_KEY)).toBe(false);
  });

  it('flytter også det gamle autosave fra før omdøbningen', async () => {
    const storage = memoryStorage({ [LEGACY_AUTOSAVE_KEY]: 'gammelt' });
    const target = memoryBackend();
    await migrateLocalStorage(target, storage);
    expect(target.value).toBe('gammelt');
    expect(storage.has(LEGACY_AUTOSAVE_KEY)).toBe(false);
  });

  it('et eksisterende autosave i lageret vinder, og localStorage ryddes alligevel', async () => {
    const storage = memoryStorage({ [AUTOSAVE_KEY]: 'fra-localstorage' });
    const target = memoryBackend('allerede-i-idb');
    await migrateLocalStorage(target, storage);
    expect(target.value).toBe('allerede-i-idb');
    expect(storage.has(AUTOSAVE_KEY)).toBe(false);
  });

  it('uden noget at flytte, og med et blokeret lager, sker der intet og der kastes ingen fejl', async () => {
    const blocked = {
      getItem: () => {
        throw new Error('blokeret');
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    await expect(migrateLocalStorage(memoryBackend(), blocked)).resolves.toBeUndefined();
  });
});

describe('genskabelse ved opstart', () => {
  it('genskaber dokument, filnavn og ændringsstatus', async () => {
    const restored = await loadAutosave(
      registry,
      memoryBackend(record({ fileName: 'a.swerk', dirty: true })),
    );
    expect(restored?.doc.id).toBe('doc1');
    expect(restored?.fileName).toBe('a.swerk');
    expect(restored?.dirty).toBe(true);
  });

  it('ugyldig JSON eller et ugyldigt dokument giver ingen genskabelse', async () => {
    expect(await loadAutosave(registry, memoryBackend('{ikke json'))).toBeNull();
    expect(
      await loadAutosave(
        registry,
        memoryBackend(JSON.stringify({ document: '{"format":"andet"}' })),
      ),
    ).toBeNull();
    expect(await loadAutosave(registry, memoryBackend(null))).toBeNull();
  });

  it('henter et autosave fra localStorage først, når lageret gives med', async () => {
    const storage = memoryStorage({ [LEGACY_AUTOSAVE_KEY]: record({ fileName: 'gammel.swerk' }) });
    const backend = memoryBackend();
    const restored = await loadAutosave(registry, backend, storage);
    expect(restored?.fileName).toBe('gammel.swerk');
    expect(storage.has(LEGACY_AUTOSAVE_KEY)).toBe(false);
  });
});

describe('createAutosaver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('samler hurtige ændringer og gemmer kun den sidste efter forsinkelsen', async () => {
    const backend = memoryBackend();
    const saver = createAutosaver(backend, { delay: 1000, maxWait: 5000 });
    saver.schedule(doc, 'a', true);
    saver.schedule(doc, 'b', true);
    expect(backend.value).toBeNull();
    await vi.advanceTimersByTimeAsync(1000);
    expect(JSON.parse(backend.value ?? '{}').fileName).toBe('b');
  });

  it('gemmer senest efter maxWait, også mens der ændres hele tiden', async () => {
    const backend = memoryBackend();
    const saver = createAutosaver(backend, { delay: 1000, maxWait: 3000 });
    for (let i = 0; i < 10; i++) {
      saver.schedule(doc, `n${i}`, true);
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(backend.value).not.toBeNull();
  });

  it('serialiserer først når der gemmes, ikke ved hver ændring', async () => {
    const serialize = vi.fn(() => '<doc>');
    const saver = createAutosaver(memoryBackend(), { delay: 1000, serialize });
    saver.schedule(doc, 'a', true);
    saver.schedule(doc, 'b', true);
    expect(serialize).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(serialize).toHaveBeenCalledTimes(1);
  });

  it('flush gemmer straks, og clear glemmer både det gemte og det ventende', async () => {
    const backend = memoryBackend();
    const saver = createAutosaver(backend);
    saver.schedule(doc, 'x', false);
    await saver.flush();
    expect(JSON.parse(backend.value ?? '{}').fileName).toBe('x');
    saver.schedule(doc, 'y', true);
    await saver.clear();
    await vi.advanceTimersByTimeAsync(5000);
    expect(backend.value).toBeNull();
  });

  it('en fuld kvote giver fejlen "quota", og dokumentet forbliver åbent', async () => {
    const quota = new DOMException('fuld', 'QuotaExceededError');
    const onError = vi.fn();
    const saver = createAutosaver(memoryBackend(null, quota), { onError });
    saver.schedule(doc, 'a', true);
    await saver.flush();
    expect(onError).toHaveBeenCalledWith('quota');
  });

  it('andre lagerfejl giver "failed", og kastes ikke videre', async () => {
    const onError = vi.fn();
    const saver = createAutosaver(memoryBackend(null, new Error('blokeret')), { onError });
    saver.schedule(doc, 'a', true);
    await expect(saver.flush()).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledWith('failed');
  });
});

describe('IndexedDB-lagringen', () => {
  it('gemmer, læser og fjerner det gemte, og det overlever en ny forbindelse', async () => {
    const factory = new IDBFactory();
    const first = indexedDbBackend(factory);
    await first.set('et autosave');
    const second = indexedDbBackend(factory);
    expect(await second.get()).toBe('et autosave');
    await second.remove();
    expect(await first.get()).toBeNull();
  });

  it('store dokumenter med billeder (over localStorages grænse) kan gemmes', async () => {
    const big = 'x'.repeat(6_000_000);
    const backend = indexedDbBackend(new IDBFactory());
    await backend.set(big);
    expect((await backend.get())?.length).toBe(big.length);
  });

  it('localStorage-backenden bruger den givne nøgle', async () => {
    const storage = memoryStorage();
    const backend = localStorageBackend(storage, 'min-nøgle');
    await backend.set('v');
    expect(storage.getItem('min-nøgle')).toBe('v');
  });
});
