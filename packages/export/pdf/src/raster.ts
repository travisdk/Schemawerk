// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import decodeWebp, { init as initWebp } from '@jsquash/webp/decode';
import { GifReader } from 'omggif';
import type { AssetLoader } from './assets';
import { encodePng } from './png';

/** PDF kan kun rumme PNG og JPEG; webp og gif omkodes til PNG ens på alle platforme. */

let webpReady: Promise<void> | null = null;

/** Afkoderen forventer browserens ImageData, som ikke findes i Node. */
function ensureImageData(): void {
  const scope = globalThis as { ImageData?: unknown };
  scope.ImageData ??= class {
    constructor(
      readonly data: Uint8ClampedArray,
      readonly width: number,
      readonly height: number,
    ) {}
  };
}

async function prepareWebp(load: AssetLoader): Promise<void> {
  ensureImageData();
  const wasm = await load('webp');
  // Hentes via globalThis, fordi typerne for WebAssembly kun findes med DOM (CLI'en har ikke DOM).
  const { WebAssembly: wasmApi } = globalThis as unknown as {
    WebAssembly: { compile(bytes: Uint8Array): Promise<object> };
  };
  await (initWebp as unknown as (module: object) => Promise<void>)(await wasmApi.compile(wasm));
}

export async function webpToPng(bytes: Uint8Array, load: AssetLoader): Promise<Uint8Array> {
  webpReady ??= prepareWebp(load);
  await webpReady;
  const image = await decodeWebp(new Uint8Array(bytes).buffer);
  return encodePng(image.width, image.height, image.data);
}

/** Første billede i en GIF (animationer vises ikke på papir). */
export function gifToPng(bytes: Uint8Array): Uint8Array {
  const gif = new GifReader(bytes as Buffer);
  const pixels = new Uint8ClampedArray(gif.width * gif.height * 4);
  gif.decodeAndBlitFrameRGBA(0, pixels);
  return encodePng(gif.width, gif.height, pixels);
}
