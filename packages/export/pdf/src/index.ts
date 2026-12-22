// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PdfService } from '@schemawerk/core';
import type { AssetLoader } from './assets';
import { FontSet } from './font-set';
import { prepare } from './prepare';

export { ASSETS, type AssetId, type AssetLoader } from './assets';
export { planPages, paperSize, PT_PER_MM, PT_PER_PX, type PagePlan } from './plan';

/** PDF-tjenesten; værten leverer skrifttypefilerne og webp-afkoderen. */
export function createPdfService(load: AssetLoader): PdfService {
  const fonts = new FontSet(load);
  return { prepare: (job) => prepare(job, fonts, load) };
}
