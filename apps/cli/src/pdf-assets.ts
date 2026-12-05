// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSETS, type AssetId } from '@schemawerk/pdf';
import { UserError } from './types';

const here = dirname(fileURLToPath(import.meta.url));

/** Skrifter og webp-afkoder: ved siden af den byggede fil (dist/fonts), i udvikling fra pakkerne. */
export async function loadPdfAsset(id: AssetId): Promise<Uint8Array> {
  const require = createRequire(import.meta.url);
  const candidates = [
    () => join(here, 'fonts', basename(ASSETS[id])),
    () => require.resolve(ASSETS[id]),
  ];
  for (const candidate of candidates) {
    try {
      return new Uint8Array(await readFile(candidate()));
    } catch {
      // Prøv næste.
    }
  }
  throw new UserError(
    `The font file ${basename(ASSETS[id])} is missing; rebuild with "pnpm build:cli".`,
  );
}
