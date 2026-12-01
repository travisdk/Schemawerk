// Copyright (c) 2026 Henrik Juhl. All rights reserved.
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
  /**
   * Lader brugeren vælge en mappe og gemmer filerne i den. Eksisterende filer overskrives kun efter
   * bekræftelse. false hvis brugeren fortryder. Platforme uden filsystem udelader den.
   */
  saveFilesToDirectory?(files: readonly OutputFile[]): Promise<boolean>;
}

/** En fil der skal gemmes i en mappe (kodeeksport). */
export interface OutputFile {
  readonly path: string;
  readonly text: string;
}

export interface SourceFilesRequest {
  readonly mode: 'directory' | 'files';
  readonly extensions: readonly string[];
}

export interface SourceFileSet {
  readonly files: readonly { readonly path: string; readonly text: string }[];
}
