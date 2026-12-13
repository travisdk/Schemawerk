// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  exampleDocument,
  FILE_EXTENSION,
  getLocale,
  importResult,
  isLegacyFileName,
  OPENABLE_EXTENSIONS,
  parseDocument,
  serializeDocument,
  type DiagramDocument,
  type DiagramExample,
} from '@schemawerk/core';
import type { FileFilter, FileRef, PlatformServices } from './platform';
import type { EditorRegistry } from './types';
import type { TextImport } from '@schemawerk/core';
import { isDirty, type EditorActions, type EditorState, type EditorStore } from './store';
import { t } from './messages';
import { errorText } from './errors';
import { preferredLines } from './line-preference-actions';
import { documentToSave } from './source-actions';

/** Gem: kun det nye format. */
export const DOCUMENT_FILTERS: readonly FileFilter[] = [
  { name: t('file.documentFilter'), extensions: [FILE_EXTENSION] },
];

/** Åbn: det nye format og filer fra før omdøbningen. */
export const OPEN_DOCUMENT_FILTERS: readonly FileFilter[] = [
  { name: t('file.documentFilter'), extensions: [...OPENABLE_EXTENSIONS] },
];

function slug(text: string): string {
  const cleaned = text
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
  return cleaned || 'diagram';
}

export function baseFileName(fileName: string | null, doc: DiagramDocument): string {
  if (fileName) return fileName.replace(/\.[^.]+$/, '') || 'diagram';
  return slug(doc.metadata.title);
}

/** Viser navnet i titellinjen: filnavn hvis gemt, ellers dokumentets titel. */
export function displayName(fileName: string | null, doc: DiagramDocument): string {
  return fileName ?? doc.metadata.title;
}

async function confirmDiscard(store: EditorStore, platform: PlatformServices): Promise<boolean> {
  const state = store.getState();
  if (state.editing) state.cancelEdit();
  if (!isDirty(store.getState())) return true;
  return platform.confirm(t('confirm.discard'));
}

export async function newDocument(
  store: EditorStore,
  platform: PlatformServices,
  typeId?: string,
): Promise<boolean> {
  if (!(await confirmDiscard(store, platform))) return false;
  const state = store.getState();
  const type = (typeId ? state.registry.get(typeId) : undefined) ?? state.registry.defaultType;
  state.loadDocument(preferredLines(state, type.createEmptyDocument()));
  return true;
}

/**
 * Åbner et indbygget eksempel i brugerens sprog som et nyt, unavngivet
 * dokument: eksemplet selv kan ikke overskrives, og Gem beder om et filnavn.
 */
export async function openExample(
  store: EditorStore,
  platform: PlatformServices,
  example: DiagramExample,
): Promise<boolean> {
  if (!store.getState().registry.get(example.diagramType)) return false;
  if (!(await confirmDiscard(store, platform))) return false;
  store.getState().loadDocument(exampleDocument(example, getLocale()));
  return true;
}

/** Lukker dokumentet og vender tilbage til velkomstskærmen (spørger ved ugemte ændringer). */
export async function goHome(store: EditorStore, platform: PlatformServices): Promise<boolean> {
  if (store.getState().welcome) return true;
  if (!(await confirmDiscard(store, platform))) return false;
  store.getState().showWelcome();
  return true;
}

export function loadFromText(
  store: EditorStore,
  text: string,
  name: string | null,
  ref: unknown,
): boolean {
  const state = store.getState();
  const result = parseDocument(text, { registry: state.registry });
  if (!result.ok) {
    const first = result.errors[0];
    const where = first?.path ? ` (${first.path})` : '';
    state.notify(
      'error',
      t('notice.openFailed', {
        message: `${first?.message ?? t('notice.unknownError')}${where}`,
      }),
    );
    return false;
  }
  state.loadDocument(result.document, { name, ref });
  if (result.migratedFrom !== undefined) {
    state.notify('info', t('notice.upgraded', { version: result.migratedFrom }));
  }
  return true;
}

export async function openDocument(
  store: EditorStore,
  platform: PlatformServices,
): Promise<boolean> {
  if (!(await confirmDiscard(store, platform))) return false;
  try {
    const file = await platform.openTextFile(OPEN_DOCUMENT_FILTERS);
    if (!file) return false;
    return loadFromText(store, file.text, file.name, file.ref);
  } catch (error) {
    store.getState().notify('error', t('notice.openFailed', { message: errorText(error) }));
    return false;
  }
}

export async function saveDocument(
  store: EditorStore,
  platform: PlatformServices,
  saveAs: boolean,
): Promise<boolean> {
  const state = store.getState();
  if (state.editing) state.cancelEdit();
  const { doc, fileName, fileRef } = store.getState();
  // En fil i det gamle format overskrives ikke: den gemmes som en ny .swerk-fil.
  const legacy = isLegacyFileName(fileName);
  const stamped: DiagramDocument = {
    ...doc,
    metadata: { ...doc.metadata, modifiedAt: new Date().toISOString() },
  };
  const out = documentToSave(platform, stamped);
  try {
    const saved = await platform.saveTextFile({
      text: serializeDocument(stamped),
      ...(out.textFor ? { textFor: out.textFor } : {}),
      suggestedName: `${baseFileName(fileName, doc)}.${FILE_EXTENSION}`,
      filters: DOCUMENT_FILTERS,
      ref: saveAs || legacy ? null : fileRef,
      ...(legacy && fileRef !== null ? { near: fileRef } : {}),
    });
    if (!saved) return false;
    // Dokumentet kan være ændret mens dialogen var åben; behold i så fald ændringerne.
    const latest = store.getState().doc;
    const next = latest === doc ? out.written : latest;
    store.getState().markSaved(next, saved.name, saved.ref);
    if (latest !== doc) store.setState({ savedDoc: out.written });
    store
      .getState()
      .notify(
        'info',
        legacy
          ? t('notice.savedNewFormat', { name: saved.name, oldName: fileName ?? '' })
          : t('notice.savedAs', { name: saved.name }),
      );
    return true;
  } catch (error) {
    store.getState().notify('error', t('notice.saveFailed', { message: errorText(error) }));
    return false;
  }
}

/**
 * Den importør der skal bruges: den valgte, medmindre teksten tydeligt er et andet af de kendte formater
 * (fx Mermaid-mindmap indsat i en Markdown-import). Så genkendes indsat tekst automatisk.
 */
export function resolveTextImporter(
  registry: EditorRegistry,
  importerId: string,
  text: string,
): { importer: TextImport; detected: boolean } | null {
  const all = registry.types.flatMap((type) => type.textImports ?? []);
  const chosen = all.find((i) => i.id === importerId);
  const match = all.find((i) => i.detect?.(text) === true);
  if (match && match !== chosen) return { importer: match, detected: true };
  return chosen ? { importer: chosen, detected: false } : null;
}

/** Opretter et nyt dokument fra tekst via en af diagramtypernes importører. */
export async function importText(
  store: EditorStore,
  platform: PlatformServices,
  text: string,
  importerId: string,
  base: FileRef | null = null,
): Promise<boolean> {
  if (!(await confirmDiscard(store, platform))) return false;
  const state = store.getState();
  const resolved = resolveTextImporter(state.registry, importerId, text);
  if (!resolved) return false;
  try {
    const refs = resolved.importer.references?.(text) ?? [];
    const resources =
      refs.length > 0 && platform.readImportFiles
        ? await platform.readImportFiles({ paths: refs, base })
        : null;
    const { document, warnings } = importResult(
      resolved.importer.import(text, resources ? { resources } : {}),
    );
    return finishImport(
      state,
      document,
      warnings,
      resolved.detected ? resolved.importer.label : null,
    );
  } catch (error) {
    state.notify('error', t('notice.importFailed', { message: errorText(error) }));
    return false;
  }
}

/** Opretter et dokument fra bytes (binære formater) med det valgte ark. */
export async function importBytes(
  store: EditorStore,
  platform: PlatformServices,
  bytes: Uint8Array,
  importer: TextImport,
  sheet: number,
): Promise<boolean> {
  if (!(await confirmDiscard(store, platform))) return false;
  const state = store.getState();
  try {
    const result = importer.importBytes?.(bytes, { sheet });
    if (!result) return false;
    const { document, warnings } = importResult(result);
    return finishImport(state, document, warnings, null);
  } catch (error) {
    state.notify('error', t('notice.importFailed', { message: errorText(error) }));
    return false;
  }
}

function finishImport(
  state: EditorState & EditorActions,
  document: DiagramDocument,
  warnings: readonly string[],
  detectedAs: string | null,
): boolean {
  state.loadDocument(preferredLines(state, document), { name: null, ref: null, dirty: true });
  if (detectedAs) state.notify('info', t('notice.importDetected', { format: detectedAs }));
  if (warnings.length > 0)
    state.notify(
      'info',
      t('notice.importWarnings', { count: warnings.length, first: warnings[0] ?? '' }),
    );
  return true;
}
