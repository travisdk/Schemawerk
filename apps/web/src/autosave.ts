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

/** Gemmer løbende det åbne dokument i localStorage (forsinket, så tastetryk samles). */
export function createAutosaver(storage: Storage = localStorage, delay = 400) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: AutosaveRecord | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!pending) return;
    try {
      storage.setItem(AUTOSAVE_KEY, JSON.stringify(pending));
    } catch {
      // Fuldt eller blokeret lager: autosave er en bekvemmelighed, ikke kritisk.
    }
    pending = null;
  };
  return {
    schedule(doc: DiagramDocument, fileName: string | null, dirty: boolean) {
      pending = {
        document: serializeDocument(doc),
        fileName,
        dirty,
        savedAt: new Date().toISOString(),
      };
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
    /** Glemmer det gemte dokument (og et ventende), fx når brugeren lukker det via Startside. */
    clear() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
      try {
        storage.removeItem(AUTOSAVE_KEY);
      } catch {
        // Blokeret lager: intet at rydde.
      }
    },
  };
}
