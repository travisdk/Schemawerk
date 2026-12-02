// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState } from 'react';
import type { CodeExportService, CodeImportService, TextImport } from '@schemawerk/core';

/** Hvilke dialoger der er åbne, og hvilke data de har. */
export interface DialogState {
  readonly importer: TextImport | null;
  readonly binaryImporter: TextImport | null;
  readonly codeService: CodeImportService | null;
  readonly exportService: CodeExportService | null;
  readonly aboutOpen: boolean;
  readonly prefsOpen: boolean;
  readonly iconsOpen: boolean;
  /** Emnet hvis note redigeres i dialogen (null når ingen dialog er åben). */
  readonly noteFor: string | null;
}

/** Sættere for dialogerne. Stabile, så de kan indgå i afhængigheder uden at ændre dem. */
export interface DialogSetters {
  setImporter(value: TextImport | null): void;
  setBinaryImporter(value: TextImport | null): void;
  setCodeService(value: CodeImportService | null): void;
  setExportService(value: CodeExportService | null): void;
  setAboutOpen(value: boolean): void;
  setPrefsOpen(value: boolean): void;
  setIconsOpen(value: boolean): void;
  setNoteFor(value: string | null): void;
}

export function useDialogs(): { state: DialogState; set: DialogSetters } {
  const [importer, setImporter] = useState<TextImport | null>(null);
  const [binaryImporter, setBinaryImporter] = useState<TextImport | null>(null);
  const [codeService, setCodeService] = useState<CodeImportService | null>(null);
  const [exportService, setExportService] = useState<CodeExportService | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [iconsOpen, setIconsOpen] = useState(false);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const state = useMemo<DialogState>(
    () => ({
      importer,
      binaryImporter,
      codeService,
      exportService,
      aboutOpen,
      prefsOpen,
      iconsOpen,
      noteFor,
    }),
    [
      importer,
      binaryImporter,
      codeService,
      exportService,
      aboutOpen,
      prefsOpen,
      iconsOpen,
      noteFor,
    ],
  );
  const set = useMemo<DialogSetters>(
    () => ({
      setImporter,
      setBinaryImporter,
      setCodeService,
      setExportService,
      setAboutOpen,
      setPrefsOpen,
      setIconsOpen,
      setNoteFor,
    }),
    [],
  );
  return { state, set };
}
