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
  type ThemeName,
} from '@schemawerk/core';
import type { FileFilter, PlatformServices } from './platform';
import { isDirty, type EditorStore } from './store';
import { t } from './messages';
import { errorText } from './errors';

/** Gem: kun det nye format. */
export const DOCUMENT_FILTERS: readonly FileFilter[] = [
  { name: t('file.documentFilter'), extensions: [FILE_EXTENSION] },
];

/** Åbn: det nye format og filer fra før omdøbningen. */
export const OPEN_DOCUMENT_FILTERS: readonly FileFilter[] = [
  { name: t('file.documentFilter'), extensions: [...OPENABLE_EXTENSIONS] },
];

export type ExportKind = 'svg' | 'png' | `text:${string}`;

export function currentTheme(): ThemeName {
  if (typeof document !== 'undefined') {
    const forced = document.documentElement.dataset.theme;
    if (forced === 'light' || forced === 'dark') return forced;
  }
  if (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches)
    return 'dark';
  return 'light';
}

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
  state.loadDocument(type.createEmptyDocument());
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
  try {
    const saved = await platform.saveTextFile({
      text: serializeDocument(stamped),
      suggestedName: `${baseFileName(fileName, doc)}.${FILE_EXTENSION}`,
      filters: DOCUMENT_FILTERS,
      ref: saveAs || legacy ? null : fileRef,
      ...(legacy && fileRef !== null ? { near: fileRef } : {}),
    });
    if (!saved) return false;
    // Dokumentet kan være ændret mens dialogen var åben; behold i så fald ændringerne.
    const latest = store.getState().doc;
    const next = latest === doc ? stamped : latest;
    store.getState().markSaved(next, saved.name, saved.ref);
    if (latest !== doc) store.setState({ savedDoc: stamped });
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

/** Rasteriserer en SVG-streng til PNG-bytes via et canvas. */
export async function svgToPng(svg: string, scale = 2): Promise<Uint8Array> {
  const size = /<svg[^>]*\swidth="(\d+(?:\.\d+)?)"[^>]*\sheight="(\d+(?:\.\d+)?)"/.exec(svg);
  const width = Number(size?.[1] ?? 800);
  const height = Number(size?.[2] ?? 600);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(t('error.rasterize')));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error(t('error.noCanvas'));
  context.scale(scale, scale);
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error(t('error.png'));
  return new Uint8Array(await blob.arrayBuffer());
}

export function renderSvg(store: EditorStore): string | null {
  const { type, doc, layout } = store.getState();
  return type.renderSvg ? type.renderSvg(doc, layout, { theme: currentTheme() }) : null;
}

export async function exportDocument(
  store: EditorStore,
  platform: PlatformServices,
  kind: ExportKind,
): Promise<boolean> {
  const state = store.getState();
  const base = baseFileName(state.fileName, state.doc);
  try {
    if (kind === 'svg' || kind === 'png') {
      const svg = renderSvg(store);
      if (!svg) {
        state.notify('error', t('notice.noImageExport'));
        return false;
      }
      const ok =
        kind === 'svg'
          ? await platform.exportFile({
              data: svg,
              suggestedName: `${base}.svg`,
              mimeType: 'image/svg+xml',
              filters: [{ name: t('export.svg'), extensions: ['svg'] }],
            })
          : await platform.exportFile({
              data: await svgToPng(svg),
              suggestedName: `${base}.png`,
              mimeType: 'image/png',
              filters: [{ name: t('export.png'), extensions: ['png'] }],
            });
      if (ok) state.notify('info', t('notice.exportedAs', { format: kind.toUpperCase() }));
      return ok;
    }
    const id = kind.slice('text:'.length);
    const exporter = state.type.textExports?.find((e) => e.id === id);
    if (!exporter) return false;
    const ok = await platform.exportFile({
      data: exporter.export(state.doc),
      suggestedName: `${base}.${exporter.extension}`,
      mimeType: exporter.mimeType,
      filters: [{ name: exporter.label, extensions: [exporter.extension] }],
    });
    if (ok) state.notify('info', t('notice.exportedAs', { format: exporter.label }));
    return ok;
  } catch (error) {
    state.notify('error', t('notice.exportFailed', { message: errorText(error) }));
    return false;
  }
}

/** Opretter et nyt dokument fra tekst via en af diagramtypernes importører. */
export async function importText(
  store: EditorStore,
  platform: PlatformServices,
  text: string,
  importerId: string,
): Promise<boolean> {
  if (!(await confirmDiscard(store, platform))) return false;
  const state = store.getState();
  for (const type of state.registry.types) {
    const importer = type.textImports?.find((i) => i.id === importerId);
    if (!importer) continue;
    try {
      const { document, warnings } = importResult(importer.import(text));
      state.loadDocument(document, { name: null, ref: null, dirty: true });
      if (warnings.length > 0)
        state.notify(
          'info',
          t('notice.importWarnings', { count: warnings.length, first: warnings[0] ?? '' }),
        );
      return true;
    } catch (error) {
      state.notify('error', t('notice.importFailed', { message: errorText(error) }));
      return false;
    }
  }
  return false;
}
