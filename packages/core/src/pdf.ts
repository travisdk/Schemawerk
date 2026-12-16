// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType, ThemeName } from './diagram-type';
import type { DiagramDocument } from './model';
import type { PageSetup } from './page-setup';

/**
 * Kontrakten for PDF og udskrift. Editoren kender kun denne; værten leverer implementeringen
 * (`@schemawerk/pdf`) og skrifttypefilerne, og indlæser den først når den skal bruges.
 */

export interface PrintJob {
  readonly type: DiagramType<unknown, unknown>;
  readonly doc: DiagramDocument;
  readonly setup: PageSetup;
  /** Id'er på de markerede elementer; bruges når opsætningen siger "kun markering". */
  readonly selection: readonly string[];
  /** Det tema appen viser; bruges kun når opsætningen bevarer temaet. */
  readonly currentTheme: ThemeName;
  /** Filnavnet uden endelse (sidehoved, sidefod og PDF-titel). */
  readonly name: string;
  readonly date: Date;
  /** Lucide-geometri (navn → indhold) for de ikoner dokumentet bruger. */
  readonly icons?: ReadonlyMap<string, string>;
  /** Det åbne underdiagram (`DiagramType.levels`); udeladt: det øverste niveau. */
  readonly scope?: string | null;
  /** Alle niveauer, i rækkefølge; hvert får sine sider med sin sti som navn. Erstatter `scope`. */
  readonly levels?: readonly PrintLevel[];
}

/** Et niveau i en udskrift med alle niveauer; `title` er stien, der skrives på siderne. */
export interface PrintLevel {
  readonly scope: string | null;
  readonly title: string;
}

/** En indlejret skrifttype, så forhåndsvisning og udskrift kan bruge præcis samme skrift. */
export interface PrintFont {
  readonly family: string;
  readonly weight: number;
  readonly style: 'normal' | 'italic';
  readonly data: Uint8Array;
}

export interface PreparedPrint {
  /** Sidens størrelse i millimeter (efter valg af retning). */
  readonly pageWidth: number;
  readonly pageHeight: number;
  readonly columns: number;
  readonly rows: number;
  /** Én selvstændig SVG pr. side, målt i punkt. */
  readonly pages: readonly string[];
  readonly fonts: readonly PrintFont[];
  toPdf(): Promise<Uint8Array>;
}

/** Opsætningen kan ikke bruges: margenerne fylder hele siden, eller der bliver for mange sider. */
export class PageSetupError extends Error {
  constructor(
    readonly code: 'margins' | 'tooManyPages' | 'emptySelection',
    message: string,
  ) {
    super(message);
    this.name = 'PageSetupError';
  }
}

export interface PdfService {
  prepare(job: PrintJob): Promise<PreparedPrint>;
}

export type PdfProvider = () => Promise<PdfService>;
