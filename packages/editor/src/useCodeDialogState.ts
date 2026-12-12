// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState } from 'react';
import type { CodeExportService, CodeImportService } from '@schemawerk/core';

/** Kodedialogerne: import, opdatering og eksport. */
export function useCodeDialogState() {
  const [codeService, setCodeService] = useState<CodeImportService | null>(null);
  /** Advarsler fra den seneste import, så de vises, også når dialogen monteres igen. */
  const [codeWarnings, setCodeWarnings] = useState<readonly string[] | null>(null);
  const [updateService, setUpdateService] = useState<CodeImportService | null>(null);
  const [exportService, setExportService] = useState<CodeExportService | null>(null);
  const state = useMemo(
    () => ({ codeService, codeWarnings, updateService, exportService }),
    [codeService, codeWarnings, updateService, exportService],
  );
  const set = useMemo(
    () => ({ setCodeService, setCodeWarnings, setUpdateService, setExportService }),
    [],
  );
  return { state, set };
}
