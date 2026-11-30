// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  parseDocument,
  serializeDocument,
  type DiagramDocument,
  type DiagramTypeRegistry,
} from '@schemawerk/core';

export const AUTOSAVE_KEY = 'schemawerk.autosave.v1';
/** Nøglen fra før omdøbningen; et dokument dér flyttes til den nye nøgle. */
export const LEGACY_AUTOSAVE_KEY = 'diagrammix.autosave.v1';

/**
 * Flytter et autosave fra den gamle nøgle til den nye, så intet går tabt ved
 * omdøbningen. Findes der allerede et under den nye nøgle, vinder det, og det
 * gamle fjernes.
 */
export function migrateLegacyAutosave(storage: Storage = localStorage): void {
  try {
    const legacy = storage.getItem(LEGACY_AUTOSAVE_KEY);
    if (legacy === null) return;
    if (storage.getItem(AUTOSAVE_KEY) === null) storage.setItem(AUTOSAVE_KEY, legacy);
    storage.removeItem(LEGACY_AUTOSAVE_KEY);
  } catch {
    // Blokeret lager: intet at flytte.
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

export function loadAutosave(
  registry: DiagramTypeRegistry<unknown, unknown>,
  storage: Storage = localStorage,
): Restored | null {
  migrateLegacyAutosave(storage);
  try {
    const raw = storage.getItem(AUTOSAVE_KEY);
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
}

/**
 * Gemmer løbende det åbne dokument i localStorage. Ændringer samles: der
 * gemmes, når der har været ro i `delay` ms, dog senest efter `maxWait` ms.
 * Dokumentet serialiseres først, når der faktisk gemmes, ikke ved hver ændring.
 * `flush` gemmer straks (fx når fanen lukkes eller skjules).
 */
export function createAutosaver(storage: Storage = localStorage, options: AutosaverOptions = {}) {
  const { delay = 1000, maxWait = 5000, serialize = serializeDocument } = options;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstPending = 0;
  let pending: Pending | null = null;
  const stop = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const flush = () => {
    stop();
    if (!pending) return;
    try {
      const record: AutosaveRecord = {
        document: serialize(pending.doc),
        fileName: pending.fileName,
        dirty: pending.dirty,
        savedAt: new Date().toISOString(),
      };
      storage.setItem(AUTOSAVE_KEY, JSON.stringify(record));
    } catch {
      // Fuldt eller blokeret lager: autosave er en bekvemmelighed, ikke kritisk.
    }
    pending = null;
  };
  return {
    schedule(doc: DiagramDocument, fileName: string | null, dirty: boolean) {
      const now = Date.now();
      if (!pending) firstPending = now;
      pending = { doc, fileName, dirty };
      stop();
      timer = setTimeout(flush, Math.max(0, Math.min(delay, firstPending + maxWait - now)));
    },
    flush,
    /** Glemmer det gemte dokument (og et ventende), fx når brugeren lukker det via Startside. */
    clear() {
      stop();
      pending = null;
      try {
        storage.removeItem(AUTOSAVE_KEY);
      } catch {
        // Blokeret lager: intet at rydde.
      }
    },
  };
}
