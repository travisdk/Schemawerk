// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { FileRef, SourceFileSet, SourceFilesRequest } from './platform';

/** Det dokument, placeringen hører til. `codeSource` er filens egne relative stier. */
export interface SourceDocument {
  readonly id: string;
  readonly codeSource?: readonly string[];
}

export interface RecalledSource {
  /** Den fulde sti, hvor platformen kender den, ellers mappens eller filernes navn. */
  readonly label: string;
  /** Browseren skal have tilladelse igen; `read` må så kun kaldes fra et klik. */
  readonly needsPermission?: boolean;
  /**
   * Læser placeringen igen. null når den ikke findes eller ikke må læses. Mangler metoden, husker
   * platformen kun navnet, og brugeren vælger selv.
   */
  read?(request: Omit<SourceFilesRequest, 'mode'>): Promise<SourceFileSet | null>;
}

/**
 * Husker, hvor hvert diagrams kode blev hentet fra, i appens lokale indstillinger. `location` er
 * den uigennemsigtige værdi fra `SourceFileSet.location`.
 */
export interface SourceMemory {
  recall(doc: SourceDocument, file: FileRef | null): Promise<RecalledSource | null>;
  remember(docId: string, location: unknown, file: FileRef | null): Promise<void>;
  forget(docId: string): Promise<void>;
  /**
   * Kaldes når dokumentet gemmes: den relative kildesti til filen. null: ingen må gemmes;
   * undefined: intet husket her, så filens egen sti bevares. Platforme uden stier udelader den.
   */
  savedAs?(doc: SourceDocument, file: FileRef): Promise<readonly string[] | null | undefined>;
}
