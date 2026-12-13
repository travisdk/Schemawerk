// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { homeDir } from '@tauri-apps/api/path';
import { exists, readDir } from '@tauri-apps/plugin-fs';
import {
  relativeSources,
  resolveSources,
  sourceCandidates,
  type RememberedSource,
  type SourceTreeProbe,
} from '@schemawerk/core';
import type { SourceDocument, SourceMemory } from '@schemawerk/editor';
import { pickSourceFiles, readSourcePaths } from './source-files';

/** Fulde stier pr. dokument-id, kun i appens lokale lager; aldrig i .swerk-filen. */
const KEY = 'schemawerk.codeSources';
const LIMIT = 200;

type Stored = Record<string, RememberedSource>;

function readAll(): Stored {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return value && typeof value === 'object' ? (value as Stored) : {};
  } catch {
    return {};
  }
}

function write(docId: string, value: RememberedSource | null): void {
  const others = Object.entries(readAll()).filter(([id]) => id !== docId);
  const next = value ? [[docId, value] as const, ...others] : others;
  localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(next.slice(0, LIMIT))));
}

const pathsOf = (value: unknown) =>
  Array.isArray(value) && value.every((p) => typeof p === 'string') && value.length > 0
    ? (value as string[])
    : null;

const names = async (dir: string) => (await readDir(dir)).map((entry) => entry.name);

/** Findes stien? Fejl (fx ingen adgang) tæller som nej. */
const found = (path: string) => exists(path).catch(() => false);

const probe = async (): Promise<SourceTreeProbe> => ({
  home: await homeDir(),
  isRepository: (dir) =>
    names(dir).then(
      (found) => found.includes('.git'),
      () => false,
    ),
});

/** Placeringerne for dokumentet i den rækkefølge, de skal prøves. */
async function candidates(doc: SourceDocument, file: string | null) {
  const stored = readAll()[doc.id];
  const fromFile = file ? await resolveSources(file, doc.codeSource, await probe()) : undefined;
  return { stored, list: sourceCandidates(stored, file, fromFile) };
}

const asPath = (file: unknown) => (typeof file === 'string' ? file : null);

export const desktopSourceMemory: SourceMemory = {
  async recall(doc, file) {
    const { list } = await candidates(doc, asPath(file));
    const first = list[0];
    if (!first) return null;
    return {
      label: first.join(', '),
      async read(request) {
        for (const paths of list) {
          const set = await readSourcePaths(paths, request).catch(() => null);
          if (set) return set;
        }
        return null;
      },
    };
  },
  async remember(docId, location, file) {
    const paths = pathsOf(location);
    if (paths) write(docId, { paths, file: asPath(file) });
  },
  async forget(docId) {
    write(docId, null);
  },
  async savedAs(doc, file) {
    const path = asPath(file);
    const { stored, list } = await candidates(doc, path);
    if (!stored || !path) return undefined;
    for (const paths of list) {
      if (!(await Promise.all(paths.map(found))).every(Boolean)) continue;
      write(doc.id, { paths, file: path });
      return (await relativeSources(path, paths, await probe())) ?? null;
    }
    return undefined;
  },
};

/** Platformens to funktioner for kildekoden: vælg den, og husk hvor den var. */
export const desktopSources = { openSourceFiles: pickSourceFiles, sources: desktopSourceMemory };
