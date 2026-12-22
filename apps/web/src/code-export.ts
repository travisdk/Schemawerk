// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createCodeExportService } from '@schemawerk/code-sync';
import type { CodeExportService } from '@schemawerk/core';

/** Kodeeksport er ren logik (ingen wasm), så den kan lægges i buildet uden ekstra filer. */
export function loadCodeExportService(): Promise<CodeExportService> {
  return Promise.resolve(createCodeExportService());
}
