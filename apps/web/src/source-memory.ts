// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceMemory } from '@schemawerk/editor';
import { pickSourceFiles, readHandles } from './source-files';
import { hasPermission, requestAccess, type WebLocation } from './source-handles';

/** Placeringen pr. dokument-id i IndexedDB, som (i modsætning til localStorage) kan holde håndtag. */
const DB = 'schemawerk-sources';
const STORE = 'sources';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB'));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => void open.result.createObjectStore(STORE);
  const db = await request(open);
  try {
    return await request(run(db.transaction(STORE, mode).objectStore(STORE)));
  } finally {
    db.close();
  }
}

export const webSourceMemory: SourceMemory = {
  async recall(doc) {
    const found = await withStore<WebLocation | undefined>('readonly', (s) => s.get(doc.id));
    if (!found) return null;
    const { name, handles } = found;
    if (!handles) return { label: name };
    return {
      label: name,
      needsPermission: !(await hasPermission(handles)),
      async read(wanted) {
        try {
          if (!(await requestAccess(handles))) return null;
          return await readHandles(handles, name, wanted);
        } catch {
          return null;
        }
      },
    };
  },
  async remember(docId, location) {
    await withStore('readwrite', (s) => s.put(location, docId));
  },
  async forget(docId) {
    await withStore('readwrite', (s) => s.delete(docId));
  },
};

/** Platformens to funktioner for kildekoden: vælg den, og husk hvor den var. */
export const webSources = { openSourceFiles: pickSourceFiles, sources: webSourceMemory };
