// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { normalizePageSetup, type PageSetup } from '@schemawerk/core';

/** Sideopsætningen huskes mellem gange (browserens og desktop-appens lokale lager). */

export const PAGE_SETUP_KEY = 'schemawerk.pageSetup';

export function loadPageSetup(): PageSetup {
  try {
    const raw = globalThis.localStorage?.getItem(PAGE_SETUP_KEY);
    return normalizePageSetup(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizePageSetup(null);
  }
}

export function storePageSetup(setup: PageSetup): void {
  try {
    globalThis.localStorage?.setItem(PAGE_SETUP_KEY, JSON.stringify(setup));
  } catch {
    // Et fuldt eller blokeret lager må ikke forhindre eksporten.
  }
}
