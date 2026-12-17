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
import { useCodeDialogState } from './useCodeDialogState';

/** Hvilke dialoger der er åbne, og hvilke data de har. */
export interface DialogState {
  readonly importer: TextImport | null;
  readonly binaryImporter: TextImport | null;
  /** En filimport der venter på et valg (formatliste eller ark). */
  readonly importFlow: ImportFlow | null;
  readonly codeService: CodeImportService | null;
  /** Advarsler fra den seneste kodeimport, så de vises, også når dialogen monteres igen. */
  readonly codeWarnings: readonly string[] | null;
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
  /** SVG eller PNG, der venter på valget mellem det åbne niveau og alle niveauer. */
  readonly exportKind: 'svg' | 'png' | null;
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
  setCodeWarnings(value: readonly string[] | null): void;
  setUpdateService(value: CodeImportService | null): void;
  setExportService(value: CodeExportService | null): void;
  setAboutOpen(value: boolean): void;
  setPrefsOpen(value: boolean): void;
  setIconsOpen(value: boolean): void;
  setNoteFor(value: string | null): void;
  setPrint(value: PrintSession | null): void;
  setExportKind(value: 'svg' | 'png' | null): void;
}

export function useDialogs(): { state: DialogState; set: DialogSetters } {
  const [importer, setImporter] = useState<TextImport | null>(null);
  const [binaryImporter, setBinaryImporter] = useState<TextImport | null>(null);
  const [importFlow, setImportFlow] = useState<ImportFlow | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [iconsOpen, setIconsOpen] = useState(false);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [print, setPrint] = useState<PrintSession | null>(null);
  const [exportKind, setExportKind] = useState<'svg' | 'png' | null>(null);
  const code = useCodeDialogState();
  const state = useMemo<DialogState>(
    () => ({
      ...code.state,
      importer,
      binaryImporter,
      importFlow,
      aboutOpen,
      prefsOpen,
      iconsOpen,
      noteFor,
      print,
      exportKind,
    }),
    [
      code.state,
      importer,
      binaryImporter,
      importFlow,
      aboutOpen,
      prefsOpen,
      iconsOpen,
      noteFor,
      print,
      exportKind,
    ],
  );
  const set = useMemo<DialogSetters>(
    () => ({
      ...code.set,
      setImporter,
      setBinaryImporter,
      setImportFlow,
      setAboutOpen,
      setPrefsOpen,
      setIconsOpen,
      setNoteFor,
      setPrint,
      setExportKind,
    }),
    [code.set],
  );
  return { state, set };
}
