// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  ExampleRegistry,
  CodeExportService,
  CodeImportService,
  PdfProvider,
} from '@schemawerk/core';
import type { AboutInfo } from './AboutDialog';
import type { ExportKind } from './export-actions';
import type { PrintIntent } from './PrintDialog';
import type { EditorStore } from './store';
import type { EditorRegistry } from './types';
import type { PlatformServices } from './platform';

/** Handlinger værten (fx desktop-appens native menu) kan udløse. */
export interface EditorApi {
  newDocument(typeId?: string): Promise<boolean>;
  open(): Promise<boolean>;
  save(): Promise<boolean>;
  saveAs(): Promise<boolean>;
  exportAs(kind: ExportKind): Promise<boolean>;
  /** Åbner dialogen for PDF og udskrift. Findes kun når værten leverer en PDF-tjeneste. */
  openPrint?(intent: PrintIntent): void;
  /** Vælger et billede fra disken og sætter det på den valgte node (som knappen i værktøjslinjen). */
  insertImage(): void;
  openImport(importerId?: string): void;
  /** Vælger en fil og importerer den; formatet udledes af endelsen. */
  importFile(): Promise<boolean>;
  /** Værten har kodeimport og kan vælge kildefiler. */
  readonly canImportCode: boolean;
  /** Åbner dialogen der læser C#- og TypeScript-kode som diagram. */
  openCodeImport(): void;
  /** Åbner dialogen der opdaterer det åbne diagram efter ændringer i koden. */
  openCodeUpdate(): void;
  /** Åbner dialogen der eksporterer klassediagrammer, ER-diagrammer m.m. som kode. */
  openCodeExport(): void;
  undo(): void;
  redo(): void;
  fitToScreen(): void;
  /** Åbner Om-dialogen (navn, version, copyright, tredjepartslicenser). */
  openAbout(): void;
  /** Åbner Indstillinger (sprog, tema m.m.). */
  openPreferences(): void;
  /** Lukker dokumentet og viser velkomstskærmen (spørger ved ugemte ændringer). */
  goHome(): Promise<boolean>;
  /** Åbner et indbygget eksempel som et nyt, unavngivet dokument. */
  openExample(exampleId: string): Promise<boolean>;
  readonly store: EditorStore;
}

export interface EditorStatus {
  readonly title: string;
  readonly fileName: string | null;
  readonly dirty: boolean;
  readonly doc: DiagramDocument;
  /** Velkomstskærmen vises; doc er da kun en pladsholder. */
  readonly welcome: boolean;
}

export interface SchemawerkEditorProps {
  readonly registry: EditorRegistry;
  readonly platform: PlatformServices;
  readonly initialDocument?: DiagramDocument;
  readonly initialFileName?: string | null;
  readonly initialDirty?: boolean;
  /**
   * Start på velkomstskærmen (vælg diagramtype eller åbn en fil).
   * Standard: ja, når der ikke er et startdokument.
   */
  readonly welcome?: boolean;
  /** Versionen m.m. til Om-dialogen. */
  readonly about?: AboutInfo;
  /** Håndtér Ctrl/Cmd+N/O/S i editoren. Slås fra når værten har native menu-genveje. */
  readonly fileShortcuts?: boolean;
  /** Indbyggede eksempler (velkomstskærmen og menuen «Eksempler»). */
  readonly examples?: ExampleRegistry;
  /** Kodeimport (C#/TypeScript); indlæses først når dialogen åbnes. Uden den vises ingen kodeimport. */
  readonly codeImport?: () => Promise<CodeImportService>;
  /** Kodeeksport (C#/TypeScript/EF Core); indlæses først når dialogen åbnes. */
  readonly codeExport?: () => Promise<CodeExportService>;
  /** PDF og udskrift; indlæses først når dialogen åbnes. Uden den vises ingen af delene. */
  readonly pdf?: PdfProvider;
  /** Diagramtyper der kan have billeder på elementer (fx mind map). Uden dem vises ingen billedhandlinger. */
  readonly imageDiagramTypes?: readonly string[];
  /** Diagramtyper der kan have noter (detaljetekst på et emne). */
  readonly noteDiagramTypes?: readonly string[];
  onReady?(api: EditorApi): void;
  onStatusChange?(status: EditorStatus): void;
}
