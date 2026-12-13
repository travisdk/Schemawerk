// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { desktopSourceMemory as memory } from './source-memory';

/** Et lille filsystem: mapperne og deres indhold. */
const disk = new Map<string, string[]>();
vi.mock('@tauri-apps/api/path', () => ({ homeDir: () => Promise.resolve('/home/ida') }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }));
vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: (path: string) => {
    const [, dir = '', name = ''] = /^(.*)\/([^/]*)$/.exec(path) ?? [];
    return Promise.resolve(disk.has(path) || Boolean(disk.get(dir)?.includes(name)));
  },
  readDir: (dir: string) => {
    const names = disk.get(dir);
    if (!names) return Promise.reject(new Error(`findes ikke: ${dir}`));
    return Promise.resolve(
      names.map((name) => ({ name, isDirectory: disk.has(`${dir}/${name}`) })),
    );
  },
  readTextFile: (path: string) => {
    const [, dir = '', name = ''] = /^(.*)\/([^/]*)$/.exec(path) ?? [];
    return disk.get(dir)?.includes(name)
      ? Promise.resolve(`// ${path}`)
      : Promise.reject(new Error(`findes ikke: ${path}`));
  },
}));

const request = { extensions: ['cs'] };
const file = '/home/ida/shop/model.swerk';
const read = async (codeSource?: string[], path: string | null = file) => {
  const doc = { id: 'd', ...(codeSource ? { codeSource } : {}) };
  const found = await memory.recall(doc, path);
  const set = await found?.read?.(request);
  return { label: found?.label, root: set ? set.root : set };
};

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
  });
  disk.clear();
  disk.set('/home/ida', ['shop', 'andet']);
  disk.set('/home/ida/shop', ['src', 'model.swerk']);
  disk.set('/home/ida/shop/src', ['Shop.cs']);
  disk.set('/home/ida/andet', ['A.cs']);
});

describe('husket placering på desktop', () => {
  it('huskes og læses igen uden at spørge', async () => {
    expect(await memory.recall({ id: 'd' }, file)).toBeNull();
    await memory.remember('d', ['/home/ida/andet'], file);
    expect(await read()).toEqual({ label: '/home/ida/andet', root: '/home/ida/andet' });
  });

  it('melder den gamle sti, når mappen er væk', async () => {
    await memory.remember('d', ['/home/ida/andet'], file);
    disk.delete('/home/ida/andet');
    disk.set('/home/ida', ['shop']);
    expect(await read()).toEqual({ label: '/home/ida/andet', root: null });
  });

  it('bruger filens relative sti uden lokal hukommelse', async () => {
    expect(await read(['src'])).toEqual({
      label: '/home/ida/shop/src',
      root: '/home/ida/shop/src',
    });
  });

  it('giver en relativ sti ved gem kun inden for filens træ', async () => {
    await memory.remember('d', ['/home/ida/shop/src'], null);
    expect(await memory.savedAs?.({ id: 'd' }, file)).toEqual(['src']);
    await memory.remember('d', ['/home/ida/andet'], file);
    expect(await memory.savedAs?.({ id: 'd' }, file)).toBeNull();
  });

  it('bevarer filens sti, når intet er husket, eller den huskede er væk', async () => {
    expect(await memory.savedAs?.({ id: 'd', codeSource: ['src'] }, file)).toBeUndefined();
    await memory.remember('d', ['/home/ida/væk'], file);
    expect(await memory.savedAs?.({ id: 'd' }, file)).toBeUndefined();
  });

  it('glemmer placeringen', async () => {
    await memory.remember('d', ['/home/ida/andet'], file);
    await memory.forget('d');
    expect(await memory.recall({ id: 'd' }, file)).toBeNull();
  });
});
