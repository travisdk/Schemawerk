// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeExportService, CodeImportService } from '@schemawerk/core';
import type { EditorApi } from './editor-types';
import type { DialogSetters } from './useDialogs';

/** Åbner kodedialogerne; tjenesterne indlæses først her. */
export function codeApi(
  codeImport: (() => Promise<CodeImportService>) | undefined,
  codeExport: (() => Promise<CodeExportService>) | undefined,
  dialogs: DialogSetters,
): Pick<EditorApi, 'openCodeImport' | 'openCodeUpdate' | 'openCodeExport'> {
  return {
    openCodeImport: () => void codeImport?.().then(dialogs.setCodeService),
    openCodeUpdate: () => void codeImport?.().then(dialogs.setUpdateService),
    openCodeExport: () => void codeExport?.().then(dialogs.setExportService),
  };
}
