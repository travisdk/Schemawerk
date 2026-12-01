// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  parseDocument,
  serializeDocument,
  type DiagramDocument,
  type DiagramTypeRegistry,
} from '@schemawerk/core';

/**
 * Autosave af det åbne dokument. Gemmes i IndexedDB, så store dokumenter med billeder kan gemmes (localStorage
 * har en lille kvote). Et autosave fra localStorage (også fra før omdøbningen) flyttes automatisk over og ryddes.
 */

export const AUTOSAVE_KEY = 'schemawerk.autosave.v1';
/** Nøglen fra før omdøbningen; et dokument dér flyttes til den nye nøgle. */
export const LEGACY_AUTOSAVE_KEY = 'diagrammix.autosave.v1';
const DB_NAME = 'schemawerk';
const STORE = 'autosave';
const RECORD = 'current';

/** Hvor autosave gemmes: en enkel nøgle/værdi-lagring (IndexedDB i appen, en hukommelsesbaseret i tests). */
export interface AutosaveBackend {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  remove(): Promise<void>;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** IndexedDB-lagringen. `factory` kan erstattes i tests (fake-indexeddb). */
export function indexedDbBackend(factory: IDBFactory = indexedDB): AutosaveBackend {
  // Forbindelsen åbnes én gang og genbruges. Så starter en skrivning ved pagehide straks (samme opgave), i
  // stedet for først efter en åbning, som browseren kan nå at afbryde ved lukning af fanen.
  let connection: Promise<IDBDatabase> | null = null;
  const open = () => {
    connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        connection = null;
        reject(request.error);
      };
    });
    return connection;
  };
  const run = async <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    async get() {
      const value = await run<unknown>('readonly', (s) => s.get(RECORD));
      return typeof value === 'string' ? value : null;
    },
    async set(value) {
      await run('readwrite', (s) => s.put(value, RECORD));
    },
    async remove() {
      await run('readwrite', (s) => s.delete(RECORD));
    },
  };
}

/** En lagring i en localStorage-nøgle (bruges kun til at flytte det gamle autosave over). */
export function localStorageBackend(storage: StorageLike, key = AUTOSAVE_KEY): AutosaveBackend {
  return {
    async get() {
      return storage.getItem(key);
    },
    async set(value) {
      storage.setItem(key, value);
    },
    async remove() {
      storage.removeItem(key);
    },
  };
}

/**
 * Flytter et autosave fra localStorage (den gamle eller den nye nøgle) over i IndexedDB og rydder localStorage.
 * Findes der allerede et i IndexedDB, vinder det. Fejl ignoreres: der er intet at flytte, eller lageret er blokeret.
 */
export async function migrateLocalStorage(
  target: AutosaveBackend,
  storage: StorageLike,
): Promise<void> {
  try {
    const legacy = storage.getItem(LEGACY_AUTOSAVE_KEY);
    const current = storage.getItem(AUTOSAVE_KEY);
    const value = current ?? legacy;
    if (value !== null && (await target.get()) === null) await target.set(value);
    if (value !== null) {
      storage.removeItem(AUTOSAVE_KEY);
      storage.removeItem(LEGACY_AUTOSAVE_KEY);
    }
  } catch {
    // Blokeret lager eller IndexedDB: intet at flytte.
  }
}

interface AutosaveRecord {
  readonly document: string;
  readonly fileName: string | null;
  readonly dirty: boolean;
  readonly savedAt: string;
}

export interface Restored {
  readonly doc: DiagramDocument;
  readonly fileName: string | null;
  readonly dirty: boolean;
}

/** Henter det gemte dokument; først flyttes et eventuelt localStorage-autosave over. Intet gemt giver null. */
export async function loadAutosave(
  registry: DiagramTypeRegistry<unknown, unknown>,
  backend: AutosaveBackend,
  storage?: StorageLike,
): Promise<Restored | null> {
  if (storage) await migrateLocalStorage(backend, storage);
  try {
    const raw = await backend.get();
    if (!raw) return null;
    const record = JSON.parse(raw) as Partial<AutosaveRecord>;
    if (typeof record.document !== 'string') return null;
    const parsed = parseDocument(record.document, { registry });
    if (!parsed.ok) return null;
    return {
      doc: parsed.document,
      fileName: typeof record.fileName === 'string' ? record.fileName : null,
      dirty: record.dirty === true,
    };
  } catch {
    return null;
  }
}

interface Pending {
  readonly doc: DiagramDocument;
  readonly fileName: string | null;
  readonly dirty: boolean;
}

export interface AutosaverOptions {
  /** Ro i så mange ms efter sidste ændring, før der gemmes. */
  readonly delay?: number;
  /** Gem senest så mange ms efter første ugemte ændring, også under løbende ændringer. */
  readonly maxWait?: number;
  /** Serialiseringen (kan erstattes i tests). */
  readonly serialize?: (doc: DiagramDocument) => string;
  /**
   * Kaldes når et autosave ikke kunne gemmes. `quota` betyder at lageret er fuldt; dokumentet er stadig åbent,
   * og intet går tabt, men det bør gemmes til en fil.
   */
  readonly onError?: (reason: 'quota' | 'failed') => void;
}

const isQuota = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');

/**
 * Gemmer løbende det åbne dokument. Ændringer samles: der gemmes, når der har været ro i `delay` ms, dog senest
 * efter `maxWait` ms. Dokumentet serialiseres først, når der faktisk gemmes. `flush` gemmer straks (fx når fanen
 * lukkes eller skjules).
 */
export function createAutosaver(backend: AutosaveBackend, options: AutosaverOptions = {}) {
  const { delay = 1000, maxWait = 5000, serialize = serializeDocument, onError } = options;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstPending = 0;
  let pending: Pending | null = null;
  const stop = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const flush = async () => {
    stop();
    const current = pending;
    if (!current) return;
    pending = null;
    try {
      const record: AutosaveRecord = {
        document: serialize(current.doc),
        fileName: current.fileName,
        dirty: current.dirty,
        savedAt: new Date().toISOString(),
      };
      await backend.set(JSON.stringify(record));
    } catch (error) {
      // Autosave er en bekvemmelighed: det åbne dokument er intakt i editoren.
      onError?.(isQuota(error) ? 'quota' : 'failed');
    }
  };
  return {
    schedule(doc: DiagramDocument, fileName: string | null, dirty: boolean) {
      const now = Date.now();
      if (!pending) firstPending = now;
      pending = { doc, fileName, dirty };
      stop();
      timer = setTimeout(
        () => void flush(),
        Math.max(0, Math.min(delay, firstPending + maxWait - now)),
      );
    },
    flush,
    /** Glemmer det gemte dokument (og et ventende), fx når brugeren lukker det via Startside. */
    async clear() {
      stop();
      pending = null;
      try {
        await backend.remove();
      } catch {
        // Blokeret lager: intet at rydde.
      }
    },
  };
}
