// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Kontrakten for en diagramtypes tekstformater (eksport og import).
import type { DiagramDocument } from './model';

export interface TextExport {
  readonly id: string;
  readonly label: string;
  readonly extension: string;
  readonly mimeType: string;
  /** `scope` gives kun til formater med `perLevel`. */
  export(doc: DiagramDocument, scope?: string | null): string;
  /** Eksporterer ét niveau i et diagram med niveauer: det viste i editoren. */
  readonly perLevel?: boolean;
  /** Formater med filer ved siden af teksten (fx billeder i en Images-mappe); skrives sammen med teksten. */
  exportFiles?(doc: DiagramDocument): {
    readonly text: string;
    readonly files: readonly { readonly path: string; readonly bytes: Uint8Array }[];
  };
  /** Det formatet ikke kan vise af dokumentet (fx billeder i OPML); vises før eksporten. */
  exportWarnings?(doc: DiagramDocument): readonly string[];
}

/** Et importeret dokument med advarsler om det, der ikke kunne læses (fx ignorerede sætninger). */
export interface ImportResult {
  readonly document: DiagramDocument;
  readonly warnings: readonly string[];
}

export interface TextImport {
  readonly id: string;
  readonly label: string;
  readonly extensions: readonly string[];
  readonly placeholder?: string;
  /**
   * Binær fil (fx en zip): værten læser bytes og kalder `importBytes` i stedet for `import`.
   * Så kan `import` (tekst) bare kaste en fejl.
   */
  readonly binary?: boolean;
  /** Om teksten er i dette format; bruges til automatisk valg af format når der indsættes tekst. */
  detect?(text: string): boolean;
  /** Ark i en binær fil med flere ark; importdialogen lader brugeren vælge (indeks = `sheet`). */
  sheets?(bytes: Uint8Array): readonly string[];
  /** Relative filer teksten refererer til (fx billeder i en FreeMind-fil); værten henter dem før importen. */
  references?(text: string): readonly string[];
  /** Kaster ved tekst der slet ikke kan læses; kan returnere advarsler for det, der blev sprunget over. */
  import(text: string, options?: TextImportOptions): DiagramDocument | ImportResult;
  /** Binære formater: læser filens bytes (og det valgte ark, hvis der er flere). */
  importBytes?(
    bytes: Uint8Array,
    options: { readonly sheet?: number },
  ): DiagramDocument | ImportResult;
}

/** Filer der er hentet til en import, adresseret med den relative sti teksten bruger. */
export interface ImportResources {
  /** Indholdet af filen, eller null hvis den ikke er hentet. */
  resolve(path: string): Uint8Array | null;
}

export interface TextImportOptions {
  readonly resources?: ImportResources;
}

/** Ensretter en importørs svar til dokument + advarsler. */
export function importResult(value: DiagramDocument | ImportResult): ImportResult {
  return 'document' in value ? value : { document: value, warnings: [] };
}
