// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRegistry, serializeDocument } from '@schemawerk/core';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import {
  AUTOSAVE_KEY,
  LEGACY_AUTOSAVE_KEY,
  createAutosaver,
  loadAutosave,
  migrateLegacyAutosave,
} from './autosave';

/** Et lager i hukommelsen med samme API som localStorage. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(initial));
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  };
}

/** Et lager, der afviser alt (privat tilstand, fuldt eller blokeret). */
function blockedStorage(): Storage {
  const fail = () => {
    throw new Error('blokeret');
  };
  return { length: 0, key: fail, getItem: fail, setItem: fail, removeItem: fail, clear: fail };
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

describe('migrateLegacyAutosave', () => {
  it('flytter et autosave fra den gamle nøgle til den nye', () => {
    const storage = memoryStorage({ [LEGACY_AUTOSAVE_KEY]: 'gammel' });
    migrateLegacyAutosave(storage);
    expect(storage.getItem(AUTOSAVE_KEY)).toBe('gammel');
    expect(storage.getItem(LEGACY_AUTOSAVE_KEY)).toBeNull();
  });

  it('lader et nyere autosave vinde og fjerner det gamle', () => {
    const storage = memoryStorage({ [LEGACY_AUTOSAVE_KEY]: 'gammel', [AUTOSAVE_KEY]: 'ny' });
    migrateLegacyAutosave(storage);
    expect(storage.getItem(AUTOSAVE_KEY)).toBe('ny');
    expect(storage.getItem(LEGACY_AUTOSAVE_KEY)).toBeNull();
  });

  it('gør intet uden et gammelt autosave og tåler et blokeret lager', () => {
    const storage = memoryStorage();
    migrateLegacyAutosave(storage);
    expect(storage.length).toBe(0);
    expect(() => migrateLegacyAutosave(blockedStorage())).not.toThrow();
  });
});

describe('loadAutosave', () => {
  it('genskaber dokument, filnavn og ændringsstatus', () => {
    const storage = memoryStorage({
      [AUTOSAVE_KEY]: record({ fileName: 'plan.swerk', dirty: true }),
    });
    expect(loadAutosave(registry, storage)).toEqual({ doc, fileName: 'plan.swerk', dirty: true });
  });

  it('henter også et autosave fra før omdøbningen', () => {
    const storage = memoryStorage({ [LEGACY_AUTOSAVE_KEY]: record({ fileName: null }) });
    expect(loadAutosave(registry, storage)?.doc).toEqual(doc);
    expect(storage.getItem(LEGACY_AUTOSAVE_KEY)).toBeNull();
  });

  it('bruger sikre standarder for felter med forkert type', () => {
    const storage = memoryStorage({ [AUTOSAVE_KEY]: record({ fileName: 42, dirty: 'ja' }) });
    expect(loadAutosave(registry, storage)).toEqual({ doc, fileName: null, dirty: false });
  });

  it.each([
    ['intet autosave', memoryStorage()],
    ['ugyldig JSON', memoryStorage({ [AUTOSAVE_KEY]: '{' })],
    ['intet dokument', memoryStorage({ [AUTOSAVE_KEY]: JSON.stringify({ fileName: 'a' }) })],
    ['ugyldigt dokument', memoryStorage({ [AUTOSAVE_KEY]: JSON.stringify({ document: '{}' }) })],
    ['blokeret lager', blockedStorage()],
  ])('giver null ved %s', (_name, storage) => {
    expect(loadAutosave(registry, storage)).toBeNull();
  });
});

describe('createAutosaver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('samler hurtige ændringer og gemmer kun den sidste efter forsinkelsen', () => {
    const storage = memoryStorage();
    const setItem = vi.spyOn(storage, 'setItem');
    const saver = createAutosaver(storage, { delay: 400 });
    saver.schedule(doc, null, true);
    saver.schedule({ ...doc, metadata: { ...doc.metadata, title: 'Senere' } }, 'a.swerk', false);
    vi.advanceTimersByTime(399);
    expect(setItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(loadAutosave(registry, storage)).toMatchObject({
      doc: { metadata: { title: 'Senere' } },
      fileName: 'a.swerk',
      dirty: false,
    });
  });

  it('flush gemmer straks, og clear glemmer både det gemte og det ventende', () => {
    const storage = memoryStorage();
    const saver = createAutosaver(storage, { delay: 400 });
    saver.schedule(doc, null, true);
    saver.flush();
    expect(storage.getItem(AUTOSAVE_KEY)).not.toBeNull();
    saver.schedule(doc, null, true);
    saver.clear();
    vi.runAllTimers();
    expect(storage.getItem(AUTOSAVE_KEY)).toBeNull();
  });

  it('serialiserer først når der gemmes, ikke ved hver ændring', () => {
    const storage = memoryStorage();
    const serialize = vi.fn(serializeDocument);
    const saver = createAutosaver(storage, { delay: 400, serialize });
    for (let i = 0; i < 20; i++) saver.schedule(doc, null, true);
    expect(serialize).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(serialize).toHaveBeenCalledTimes(1);
  });

  it('gemmer senest efter maxWait, også mens der ændres hele tiden', () => {
    const storage = memoryStorage();
    const setItem = vi.spyOn(storage, 'setItem');
    const saver = createAutosaver(storage, { delay: 400, maxWait: 1000 });
    for (let t = 0; t < 1200; t += 100) {
      saver.schedule(doc, null, true);
      vi.advanceTimersByTime(100);
    }
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('tåler et fuldt eller blokeret lager', () => {
    const saver = createAutosaver(blockedStorage(), { delay: 400 });
    saver.schedule(doc, null, true);
    expect(() => saver.flush()).not.toThrow();
    expect(() => saver.clear()).not.toThrow();
  });
});
