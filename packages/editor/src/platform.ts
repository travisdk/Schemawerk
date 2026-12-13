// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportResources, PrintFont } from '@schemawerk/core';
import type { SourceMemory } from './source-memory';

export interface FileFilter {
  readonly name: string;
  readonly extensions: readonly string[];
}

/** Uigennemsigtig reference til en fil (en FileSystemFileHandle på web, en sti på desktop). */
export type FileRef = unknown;

/** En binær fil (fx en zip) læst som bytes. */
export interface BinaryFile {
  readonly name: string;
  readonly bytes: Uint8Array;
  /** Reference til filen, så filer ved siden af den (billeder) kan findes. */
  readonly ref?: FileRef | null;
}

export interface OpenedFile {
  readonly name: string;
  readonly text: string;
  readonly ref: FileRef | null;
}

export interface SaveRequest {
  readonly text: string;
  readonly suggestedName: string;
  readonly filters: readonly FileFilter[];
  /** Er der en reference, gemmes direkte uden dialog (almindelig "Gem"). */
  readonly ref: FileRef | null;
  /** En eksisterende fil, hvis mappe gem-dialogen bør starte i (fx en fil fra før omdøbningen). */
  readonly near?: FileRef;
  /**
   * Teksten til netop den valgte fil (fx med kildestien set fra den). Platforme med stier bruger
   * den i stedet for `text`, når den er sat.
   */
  readonly textFor?: (ref: FileRef) => Promise<string>;
}

export interface SavedFile {
  readonly name: string;
  readonly ref: FileRef | null;
}

export interface ExportRequest {
  readonly data: string | Uint8Array;
  readonly suggestedName: string;
  readonly mimeType: string;
  readonly filters: readonly FileFilter[];
}

/**
 * Alt editoren har brug for fra værtsplatformen. Web og desktop leverer hver
 * deres implementering; editoren kender kun dette interface.
 */
export interface PlatformServices {
  readonly kind: 'web' | 'desktop' | 'test';
  /** Viser en åbn-dialog og læser filen som tekst. null hvis brugeren fortryder. */
  openTextFile(filters: readonly FileFilter[]): Promise<OpenedFile | null>;
  /** Viser en åbn-dialog og læser filen som bytes (binære formater, fx XMind). null hvis fortrudt. */
  openBinaryFile?(filters: readonly FileFilter[]): Promise<BinaryFile | null>;
  /** Gemmer tekst; viser en gem-dialog hvis der ikke er en reference. null hvis fortrudt. */
  saveTextFile(request: SaveRequest): Promise<SavedFile | null>;
  /** Gemmer en eksporteret fil (altid via dialog eller download). false hvis fortrudt. */
  exportFile(request: ExportRequest): Promise<boolean>;
  /** Spørger brugeren om bekræftelse. */
  confirm(message: string): Promise<boolean>;
  /**
   * Følger en fil og kalder `onChange` med den nye tekst, når et andet program ændrer den (ikke
   * når editoren selv gemmer). Returnerer en funktion der stopper overvågningen. Platforme uden
   * adgang til filen (web) udelader den.
   */
  watchFile?(ref: FileRef, onChange: (text: string) => void): () => void;
  /**
   * Lader brugeren vælge en mappe (med undermapper) eller flere filer og læser de tekstfiler,
   * der har en af endelserne. Stier er relative med / som skilletegn og begynder med mappens navn.
   * null hvis brugeren fortryder. Platforme uden filadgang udelader den.
   */
  openSourceFiles?(request: SourceFilesRequest): Promise<SourceFileSet | null>;
  /** Husker, hvor hvert diagrams kode blev hentet fra. */
  readonly sources?: SourceMemory;
  /**
   * Henter de filer en import refererer til (billeder i en FreeMind-fil). `paths` er relative stier; `base`
   * er filen teksten kom fra (desktop: søges i dens mappe). Web lader brugeren vælge mappen eller filerne.
   * null hvis intet kan hentes; filer der mangler giver en advarsel i importen.
   */
  readImportFiles?(request: ImportFilesRequest): Promise<ImportResources | null>;
  /**
   * Gemmer en tekstfil med filer ved siden af (desktop: en Images-mappe ved siden af .mm-filen). Platforme
   * uden det får en zip-fil i stedet (se export-actions). false hvis fortrudt.
   */
  exportBundle?(request: BundleExportRequest): Promise<boolean>;
  /**
   * Lader brugeren vælge en mappe og gemmer filerne i den. Eksisterende filer overskrives kun efter
   * bekræftelse. false hvis brugeren fortryder. Platforme uden filsystem udelader den.
   */
  saveFilesToDirectory?(files: readonly OutputFile[]): Promise<boolean>;
  /**
   * Udskriver siderne gennem systemets udskriftsdialog med samme sideopsætning som PDF'en.
   * 'unavailable' når platformen ikke kan det; så tilbydes brugeren at gemme PDF'en og åbne den.
   */
  printPages?(request: PrintRequest): Promise<'printed' | 'unavailable'>;
  /**
   * Gemmer PDF'en (web: download; desktop: gem-dialog uden stille overskrivning) og åbner den i
   * standardprogrammet, når `open` er sat og platformen kan. Uden metoden bruges `exportFile`.
   */
  savePdf?(request: SavePdfRequest): Promise<boolean>;
}

export interface PrintRequest {
  readonly title: string;
  /** Sidens størrelse i millimeter. */
  readonly pageWidth: number;
  readonly pageHeight: number;
  /** Én SVG pr. side. */
  readonly pages: readonly string[];
  readonly fonts: readonly PrintFont[];
}

export interface SavePdfRequest {
  readonly data: Uint8Array;
  readonly suggestedName: string;
  readonly open?: boolean;
}

export interface ImportFilesRequest {
  readonly paths: readonly string[];
  readonly base: FileRef | null;
}

/** En tekstfil og de binære filer ved siden af den (fx billeder i en Images-mappe). */
export interface BundleExportRequest {
  readonly text: string;
  readonly suggestedName: string;
  readonly filters: readonly FileFilter[];
  readonly files: readonly { readonly path: string; readonly bytes: Uint8Array }[];
}

/** En fil der skal gemmes i en mappe (kodeeksport). */
export interface OutputFile {
  readonly path: string;
  readonly text: string;
}

export interface SourceFilesRequest {
  readonly mode: 'directory' | 'files';
  readonly extensions: readonly string[];
  /** Filer der også skal med, uanset endelsen (fx `package.json`). */
  readonly names?: readonly string[];
}

export interface SourceFileSet {
  /** Den valgte mappes fulde sti, når platformen kender den; bruges til at huske valgene. */
  readonly root?: string;
  /** Uigennemsigtig værdi, der gør det muligt at læse det samme igen (se SourceMemory). */
  readonly location?: unknown;
  readonly files: readonly { readonly path: string; readonly text: string }[];
}
