// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { unzipSync } from 'fflate';
import { t, type MessageKey } from '../messages';

/**
 * Læser en zip-fil med grænser: højst et antal filer, en samlet størrelse, og et forhold mellem
 * udpakket og pakket størrelse som afviser zip-bomber. Kun de ønskede filer udpakkes.
 */

export interface ZipLimits {
  readonly maxEntries: number;
  readonly maxTotalBytes: number;
  readonly maxRatio: number;
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxEntries: 500,
  maxTotalBytes: 50_000_000,
  maxRatio: 200,
};

/** Fejl fra zip-læsningen; meddelelsen er oversat. */
export class UnsafeZipError extends Error {
  constructor(key: MessageKey) {
    super(t(key));
  }
}

/** Udpakker de navngivne filer; andre filer i arkivet udpakkes ikke. Fejl ved grænseoverskridelse. */
export function readZipEntries(
  bytes: Uint8Array,
  wanted: (name: string) => boolean,
  limits: ZipLimits = DEFAULT_ZIP_LIMITS,
): Map<string, Uint8Array> {
  let entries = 0;
  let total = 0;
  const files = unzipSync(bytes, {
    filter(file) {
      entries++;
      if (entries > limits.maxEntries) throw new UnsafeZipError('error.zipTooManyFiles');
      total += file.originalSize;
      if (total > limits.maxTotalBytes) throw new UnsafeZipError('error.zipTooLarge');
      if (
        file.originalSize > 1_000_000 &&
        file.originalSize / Math.max(file.size, 1) > limits.maxRatio
      )
        throw new UnsafeZipError('error.zipBomb');
      return wanted(file.name);
    },
  });
  return new Map(Object.entries(files));
}

/** Er bytes en zip-fil (PK-signatur)? */
export function isZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}
