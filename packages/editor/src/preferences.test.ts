// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Et lager der opfører sig som localStorage, så indstillinger kan læses igen efter genindlæsning. */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    data,
  };
}

/** Indlæser preferences-modulet på ny, så det læser det lagrede valg. */
async function loadPreferences(storage: ReturnType<typeof memoryStorage>) {
  vi.stubGlobal('localStorage', storage);
  vi.resetModules();
  return import('./preferences');
}

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('minikort-indstillingen', () => {
  it('er automatisk som standard', async () => {
    const prefs = await loadPreferences(memoryStorage());
    expect(prefs.getPreferences().minimap).toBe('auto');
  });

  it('huskes efter genindlæsning', async () => {
    const storage = memoryStorage();
    const first = await loadPreferences(storage);
    first.setPreferences({ ...first.getPreferences(), minimap: 'always' });
    expect(JSON.parse(storage.data.get('schemawerk.preferences') ?? '{}').minimap).toBe('always');

    const second = await loadPreferences(storage);
    expect(second.getPreferences().minimap).toBe('always');
  });

  it('en ugyldig gemt værdi falder tilbage til automatisk', async () => {
    const storage = memoryStorage({
      'schemawerk.preferences': JSON.stringify({ theme: 'dark', minimap: 'sometimes' }),
    });
    const prefs = await loadPreferences(storage);
    expect(prefs.getPreferences()).toMatchObject({ theme: 'dark', minimap: 'auto' });
  });
});
