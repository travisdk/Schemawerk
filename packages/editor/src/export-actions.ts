// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createZip,
  iconRefsIn,
  type LevelChoice,
  type TextExport,
  type ThemeName,
  type ZipEntry,
} from '@schemawerk/core';
import { levelSheets } from './level-sheets';
import { iconMarkupFor } from './icon-library';
import { errorText } from './errors';
import { baseFileName } from './file-actions';
import { t } from './messages';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';

/** Eksport af det åbne dokument: SVG, PNG (via canvas) og typens tekstformater. */

export type ExportKind = 'svg' | 'png' | `text:${string}`;

/** Det tema der vises nu (valgt i Indstillinger eller fra systemet); bruges til billeder. */
export function currentTheme(): ThemeName {
  if (typeof document !== 'undefined') {
    const forced = document.documentElement.dataset.theme;
    if (forced === 'light' || forced === 'dark') return forced;
  }
  if (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches)
    return 'dark';
  return 'light';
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

/**
 * SVG for det aktuelle diagram; ikonerne i dokumentet hentes først, så de tegnes som vektorer.
 * Med et niveau (`scope`) tegnes det niveau i stedet for det åbne.
 */
export async function renderSvg(store: EditorStore, scope?: string | null): Promise<string | null> {
  const { type, doc, layout } = store.getState();
  if (!type.renderSvg) return null;
  const shown = scope === undefined ? layout : type.layout(doc, { scope });
  const icons = await iconMarkupFor(iconRefsIn(doc.nodes));
  return type.renderSvg(doc, shown, { theme: currentTheme(), icons });
}

/**
 * Tekstformat: med filer (billeder) gemmes teksten og Images-mappen sammen; uden platformsstøtte pakkes de
 * i en zip. Det formatet ikke kan vise, nævnes i en besked efter eksporten.
 */
async function exportTextFormat(
  store: EditorStore,
  platform: PlatformServices,
  exporter: TextExport,
  base: string,
): Promise<boolean> {
  const state = store.getState();
  const bundle = exporter.exportFiles?.(state.doc);
  const scope = exporter.perLevel ? state.scope : undefined;
  const text = bundle ? bundle.text : exporter.export(state.doc, scope);
  const files = bundle?.files ?? [];
  const name = `${base}.${exporter.extension}`;
  const filters = [{ name: exporter.label, extensions: [exporter.extension] }];
  const ok =
    files.length === 0
      ? await platform.exportFile({
          data: text,
          suggestedName: name,
          mimeType: exporter.mimeType,
          filters,
        })
      : platform.exportBundle
        ? await platform.exportBundle({ text, suggestedName: name, filters, files })
        : await platform.exportFile({
            data: createZip([{ path: name, text }, ...files]),
            suggestedName: `${base}.zip`,
            mimeType: 'application/zip',
            filters: [{ name: 'ZIP', extensions: ['zip'] }],
          });
  if (ok) state.notify('info', t('notice.exportedAs', { format: exporter.label }));
  const warnings = exporter.exportWarnings?.(state.doc) ?? [];
  if (ok && warnings.length > 0) state.notify('info', warnings.join(' '));
  return ok;
}

/** Alle niveauer som filer: én pr. niveau, nummereret i rækkefølge og med stien i navnet. */
async function levelFiles(
  store: EditorStore,
  kind: 'svg' | 'png',
  base: string,
): Promise<ZipEntry[]> {
  const { type, doc } = store.getState();
  const files: ZipEntry[] = [];
  for (const [i, sheet] of (levelSheets(type, doc) ?? []).entries()) {
    const svg = await renderSvg(store, sheet.scope);
    if (!svg) continue;
    const stem = `${base}-${String(i + 1).padStart(2, '0')}-${sheet.title.replace(/[^\p{L}\p{N}.]+/gu, '-')}`;
    files.push(
      kind === 'svg'
        ? { path: `${stem}.svg`, text: svg }
        : { path: `${stem}.png`, bytes: await svgToPng(svg) },
    );
  }
  return files;
}

/**
 * Alle niveauer: på desktop gemmes filerne i en mappe brugeren vælger; på web pakkes de i en zip-fil.
 */
async function exportAllLevels(
  store: EditorStore,
  platform: PlatformServices,
  kind: 'svg' | 'png',
  base: string,
): Promise<boolean> {
  const files = await levelFiles(store, kind, base);
  if (files.length === 0) {
    store.getState().notify('error', t('notice.noImageExport'));
    return false;
  }
  const ok = platform.saveFilesToDirectory
    ? await platform.saveFilesToDirectory(files)
    : await platform.exportFile({
        data: createZip(files),
        suggestedName: `${base}-${kind}.zip`,
        mimeType: 'application/zip',
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
      });
  if (ok) store.getState().notify('info', t('notice.exportedAs', { format: kind.toUpperCase() }));
  return ok;
}

export async function exportDocument(
  store: EditorStore,
  platform: PlatformServices,
  kind: ExportKind,
  levels: LevelChoice = 'open',
): Promise<boolean> {
  const state = store.getState();
  const base = baseFileName(state.fileName, state.doc);
  try {
    if ((kind === 'svg' || kind === 'png') && levels === 'all' && state.type.levels) {
      return await exportAllLevels(store, platform, kind, base);
    }
    if (kind === 'svg' || kind === 'png') {
      const svg = await renderSvg(store);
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
    return await exportTextFormat(store, platform, exporter, base);
  } catch (error) {
    state.notify('error', t('notice.exportFailed', { message: errorText(error) }));
    return false;
  }
}
