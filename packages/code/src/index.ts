// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Offentligt API: det apps og andre pakker bruger. Tests importerer fra filerne direkte.
export { createCodeImportService, languageOf, LANGUAGES } from './service';
export { isMsbuildFile, isSolutionFile, PROJECT_EXTENSIONS } from './msbuild';
export type { WasmLoader, WasmName } from './wasm';
export { createCodeExportService } from './gen-service';
