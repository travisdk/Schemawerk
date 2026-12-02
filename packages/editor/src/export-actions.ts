// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createZip, lucideNamesIn, type TextExport, type ThemeName } from '@schemawerk/core';
import { lucideMarkupFor } from './lucide-library';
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

/** SVG for det aktuelle diagram; ikonerne i dokumentet hentes først, så de tegnes som vektorer. */
export async function renderSvg(store: EditorStore): Promise<string | null> {
  const { type, doc, layout } = store.getState();
  if (!type.renderSvg) return null;
  const icons = await lucideMarkupFor(lucideNamesIn(doc.nodes));
  return type.renderSvg(doc, layout, { theme: currentTheme(), icons });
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
  const text = bundle ? bundle.text : exporter.export(state.doc);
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

export async function exportDocument(
  store: EditorStore,
  platform: PlatformServices,
  kind: ExportKind,
): Promise<boolean> {
  const state = store.getState();
  const base = baseFileName(state.fileName, state.doc);
  try {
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
