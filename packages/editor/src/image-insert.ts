// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  COMPRESS_ABOVE_BYTES,
  composite,
  DEFAULT_IMAGE_WIDTH,
  imageDimensions,
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_SIDE,
  makeAsset,
  sanitizeSvgReport,
  sniffImageMime,
  addImageCommand,
  setNodeImageCommand,
  type ImageMime,
} from '@schemawerk/core';
import type { EditorStore } from './store';
import { errorText } from './errors';
import { t } from './messages';

/**
 * Billeder ved indsættelse: SVG renses (scripts og eksterne referencer fjernes), store billeder nedskaleres til
 * højst 2048 px på den længste side, og fotos komprimeres. Et billede over 2 MB efter komprimering afvises.
 */

export interface PreparedImage {
  readonly bytes: Uint8Array;
  readonly mime: ImageMime;
  readonly width: number;
  readonly height: number;
}

async function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', quality),
  );
  if (blob && blob.type === 'image/webp') return blob;
  // WebP understøttes ikke her: PNG er den sikre udvej (bevarer gennemsigtighed).
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'),
  );
}

/** Tegner et billede i et canvas i den ønskede skala; GIF giver første billede. */
async function scaled(
  source: Blob,
  scale: number,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const bitmap = await createImageBitmap(source);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { canvas, width, height };
}

/** Forbehandler en fil til et billede der må gemmes i dokumentet. Kaster med en forståelig besked. */
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  const original = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImageMime(original);
  if (!sniffed || !(IMAGE_MIME_TYPES as readonly string[]).includes(sniffed))
    throw new Error(t('image.badType'));
  if (sniffed === 'image/svg+xml') {
    const report = sanitizeSvgReport(await file.text());
    if (!report) throw new Error(t('image.badType'));
    const bytes = new TextEncoder().encode(report.svg);
    const size = imageDimensions(bytes, 'image/svg+xml') ?? {
      width: DEFAULT_IMAGE_WIDTH,
      height: DEFAULT_IMAGE_WIDTH,
    };
    if (bytes.length > MAX_IMAGE_BYTES) throw new Error(t('image.tooLargeAfter'));
    return { bytes, mime: 'image/svg+xml', ...size };
  }
  const size = imageDimensions(original, sniffed as ImageMime);
  const large = !size || Math.max(size.width, size.height) > MAX_IMAGE_SIDE;
  if (size && !large && original.length <= COMPRESS_ABOVE_BYTES && sniffed !== 'image/gif')
    return { bytes: original, mime: sniffed as ImageMime, ...size };
  // Nedskalér og komprimér: først kvalitet, så størrelse, indtil billedet er under 2 MB.
  const base = size ? Math.min(1, MAX_IMAGE_SIDE / Math.max(size.width, size.height)) : 1;
  let scale = base;
  for (let attempt = 0; attempt < 4; attempt++) {
    const { canvas, width, height } = await scaled(file, scale);
    for (const quality of [0.85, 0.7]) {
      const blob = await encode(canvas, quality);
      if (blob.size <= MAX_IMAGE_BYTES) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return {
          bytes,
          mime: blob.type === 'image/webp' ? 'image/webp' : 'image/png',
          width,
          height,
        };
      }
    }
    scale *= 0.75;
  }
  throw new Error(t('image.tooLargeAfter'));
}

/** Indsætter en fil som billedet på noden (ét undo-trin). Returnerer false og viser en besked ved fejl. */
export async function insertImage(
  store: EditorStore,
  file: Blob,
  nodeId: string | null,
): Promise<boolean> {
  const state = store.getState();
  if (!nodeId) {
    state.notify('error', t('image.selectNode'));
    return false;
  }
  try {
    const prepared = await prepareImage(file);
    const { id, asset } = makeAsset(prepared.bytes, prepared.mime, prepared.width, prepared.height);
    const width = Math.min(prepared.width, DEFAULT_IMAGE_WIDTH);
    const command = composite(t('command.setImage'), [
      addImageCommand(state.doc, id, asset, t('command.setImage')),
      setNodeImageCommand(nodeId, id, width, t('command.setImage')),
    ]);
    return state.dispatch({ command });
  } catch (error) {
    state.notify('error', t('image.failed', { message: errorText(error) }));
    return false;
  }
}

/** Fjerner billedet fra noden (ét undo-trin). */
export function removeImage(store: EditorStore, nodeId: string): boolean {
  return store
    .getState()
    .dispatch({ command: setNodeImageCommand(nodeId, null, undefined, t('command.removeImage')) });
}
