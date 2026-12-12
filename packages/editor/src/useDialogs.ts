// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState } from 'react';
import type {
  CodeExportService,
  CodeImportService,
  PdfService,
  TextImport,
} from '@schemawerk/core';
import type { ImportFlow } from './file-import-actions';
import type { PrintIntent } from './PrintDialog';

/** Hvilke dialoger der er åbne, og hvilke data de har. */
export interface DialogState {
  readonly importer: TextImport | null;
  readonly binaryImporter: TextImport | null;
  /** En filimport der venter på et valg (formatliste eller ark). */
  readonly importFlow: ImportFlow | null;
  readonly codeService: CodeImportService | null;
  /** Åben «Opdater fra kode»-dialog. */
  readonly updateService: CodeImportService | null;
  readonly exportService: CodeExportService | null;
  readonly aboutOpen: boolean;
  readonly prefsOpen: boolean;
  readonly iconsOpen: boolean;
  /** Emnet hvis note redigeres i dialogen (null når ingen dialog er åben). */
  readonly noteFor: string | null;
  /** PDF og udskrift, når PDF-tjenesten er indlæst. */
  readonly print: PrintSession | null;
}

export interface PrintSession {
  readonly service: PdfService;
  readonly intent: PrintIntent;
}

/** Sættere for dialogerne. Stabile, så de kan indgå i afhængigheder uden at ændre dem. */
export interface DialogSetters {
  setImporter(value: TextImport | null): void;
  setBinaryImporter(value: TextImport | null): void;
  setImportFlow(value: ImportFlow | null): void;
  setCodeService(value: CodeImportService | null): void;
  setUpdateService(value: CodeImportService | null): void;
  setExportService(value: CodeExportService | null): void;
  setAboutOpen(value: boolean): void;
  setPrefsOpen(value: boolean): void;
  setIconsOpen(value: boolean): void;
  setNoteFor(value: string | null): void;
  setPrint(value: PrintSession | null): void;
}

export function useDialogs(): { state: DialogState; set: DialogSetters } {
  const [importer, setImporter] = useState<TextImport | null>(null);
  const [binaryImporter, setBinaryImporter] = useState<TextImport | null>(null);
  const [importFlow, setImportFlow] = useState<ImportFlow | null>(null);
  const [codeService, setCodeService] = useState<CodeImportService | null>(null);
  const [updateService, setUpdateService] = useState<CodeImportService | null>(null);
  const [exportService, setExportService] = useState<CodeExportService | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [iconsOpen, setIconsOpen] = useState(false);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [print, setPrint] = useState<PrintSession | null>(null);
  const state = useMemo<DialogState>(
    () => ({
      importer,
      binaryImporter,
      importFlow,
      codeService,
      updateService,
      exportService,
      aboutOpen,
      prefsOpen,
      iconsOpen,
      noteFor,
      print,
    }),
    [
      importer,
      binaryImporter,
      importFlow,
      codeService,
      updateService,
      exportService,
      aboutOpen,
      prefsOpen,
      iconsOpen,
      noteFor,
      print,
    ],
  );
  const set = useMemo<DialogSetters>(
    () => ({
      setImporter,
      setBinaryImporter,
      setImportFlow,
      setCodeService,
      setUpdateService,
      setExportService,
      setAboutOpen,
      setPrefsOpen,
      setIconsOpen,
      setNoteFor,
      setPrint,
    }),
    [],
  );
  return { state, set };
}
