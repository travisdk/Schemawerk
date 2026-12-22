// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from './model';
import type { ImportResult } from './diagram-type';

/**
 * Kontrakten for kode ↔ diagram. Editoren kender kun disse typer; implementeringen ligger i
 * `@schemawerk/code-sync`, og værterne (web, desktop, kommandolinje) registrerer den ligesom eksemplerne.
 */

/** En kildefil: en sti (relativ, med / som skilletegn) og dens tekst. */
export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

export type CodeLanguage = 'csharp' | 'typescript';

export interface CodeLanguageInfo {
  readonly id: CodeLanguage;
  readonly label: string;
  readonly extensions: readonly string[];
}

export type CodeImportTarget = 'class' | 'er';

/**
 * Hvad et klassediagram skal vise: domænemodellen, præcis EF Core-modellen, udvalgte projekter
 * eller alt.
 */
export type CodeFocus = 'domain' | 'ef' | 'projects' | 'all';

/** Grupper der udelades som standard; `other` er typer uden for domænet. */
export type CodeRole =
  | 'test'
  | 'migration'
  | 'dbcontext'
  | 'entry'
  | 'extension'
  | 'controller'
  | 'handler'
  | 'message'
  | 'validator'
  | 'dto'
  | 'mapping'
  | 'infrastructure'
  | 'repository'
  | 'domain-service'
  | 'domain-event'
  | 'config'
  | 'generated'
  | 'other';

export interface CodeFilter {
  /** Udeladt: `domain`. */
  readonly focus?: CodeFocus;
  /** Projektnavne ved fokus `projects`; udeladt: alle. */
  readonly projects?: readonly string[];
  /** Udeladte grupper der alligevel skal med. */
  readonly roles?: readonly CodeRole[];
  /** Grene i træet (`Projekt/Navnerum/…`) der skal med hhv. ikke med; den længste sti vinder. */
  readonly include?: readonly string[];
  readonly exclude?: readonly string[];
  /** Kun typer højst `depth` relationsled fra de navngivne typer. */
  readonly around?: { readonly types: readonly string[]; readonly depth: number };
}

export interface CodeOutlineType {
  readonly name: string;
  /** Projekt og derefter navnerum (C#) eller mapper (TypeScript). */
  readonly path: readonly string[];
  /** Gruppen typen genkendes som; null for typer uden en særlig rolle. */
  readonly role: CodeRole | null;
  readonly selected: boolean;
}

/** Hvad filerne indeholder, og hvad valgene vil tage med, så det kan vises før importen. */
export interface CodeOutline {
  readonly types: readonly CodeOutlineType[];
  readonly projects: readonly string[];
  /** Navnet på løsningsfilen (`.sln`/`.slnx`), hvis der er en. */
  readonly solution: string | null;
  readonly warnings: readonly string[];
  /** Det brugte fokus: det valgte, ellers datamodellen (EF Core) når der er en, ellers domænemodellen. */
  readonly focus: CodeFocus;
  /** Koden har en DbContext med en EF Core-model. */
  readonly hasEfModel: boolean;
}

/** Valgene bag et klassediagram: det diagrammet husker, og det en opdatering kan ændre. */
export interface CodeClassChoices {
  readonly languages: readonly CodeLanguage[];
  readonly includePrivate: boolean;
  readonly foldInherited: boolean;
  /** Fælles basisklasser er skjult (se `DiagramDocument.hidden`). Udeladt: ikke skjult. */
  readonly hideBases?: boolean;
  /** Id-referencer uden navigation: association (standard) eller association med «by id». */
  readonly idReferences?: 'association' | 'by-id';
  /** Skjul fremmednøgle-felter, der hører til en navigation. Udeladt: skjult. */
  readonly hideForeignKeys?: boolean;
  readonly filter: CodeFilter;
}

export interface CodeImportOptions {
  /** Udvælgelsen til et klassediagram. */
  readonly filter?: CodeFilter;
  readonly languages: readonly CodeLanguage[];
  /** Tag private (og private protected) medlemmer med. */
  readonly includePrivate: boolean;
  /** Klassediagram: vis nedarvede medlemmer i de afledte klasser i stedet for i tekniske baseklasser. */
  readonly foldInherited?: boolean;
  /** Klassediagram: skjul fælles basisklasser, der arves af mindst tre andre klasser (arvepilene følger med). */
  readonly hideBases?: boolean;
  /** Klassediagram: id-referencer uden navigation som association (standard) eller med «by id». */
  readonly idReferences?: 'association' | 'by-id';
  /** Klassediagram: skjul fremmednøgle-felter, der hører til en navigation (standard: ja). */
  readonly hideForeignKeys?: boolean;
  /** Klassediagram, eller ER-diagram af EF Core-modellen (kun C# med en DbContext). */
  readonly target: CodeImportTarget;
  /**
   * ER-diagram: `context` læser DbContext og entitetsklasserne; `snapshot` læser EF Cores `ModelSnapshot` fra
   * migrationerne, som er den færdigberegnede model og den mest præcise kilde. Udeladt: `snapshot`, hvis
   * filerne har en, ellers `context`.
   */
  readonly efSource?: 'context' | 'snapshot';
}

/** Hvad en samling filer indeholder, så dialogen kan tilbyde de rigtige valg. */
export interface CodeImportAnalysis {
  readonly files: Readonly<Record<CodeLanguage, number>>;
  readonly hasDbContext: boolean;
  /** Der er en `ModelSnapshot` (EF Core-migrationer) i filerne. */
  readonly hasModelSnapshot: boolean;
}

/** En forskel mellem diagrammet og koden, vist før opdateringen anvendes. */
export interface CodeChange {
  readonly kind: 'added' | 'removed' | 'changed' | 'renamed';
  readonly element: 'table' | 'column' | 'index' | 'relation' | 'class' | 'member';
  /** Fx `Booking`, `Booking.Fee` eller `Booking → Artist`. */
  readonly name: string;
  /** Hvad der er ændret (`type int → long`) eller det gamle navn. */
  readonly detail?: string;
  /** Ændringen skyldes nye valg (`choices`), ikke koden. Udeladt: koden. */
  readonly cause?: 'choices';
}

export interface CodeUpdateResult {
  /** Diagrammet opdateret efter koden; id'er, placering og stil er bevaret. */
  readonly document: DiagramDocument;
  readonly changes: readonly CodeChange[];
  readonly warnings: readonly string[];
  /** Diagrammet får andre valg at huske, også hvis intet andet ændres. */
  readonly choicesChanged?: boolean;
}

export interface CodeImportService {
  readonly languages: readonly CodeLanguageInfo[];
  /**
   * Endelser på projektfiler (`csproj`, `props`, `targets`). Værterne tager dem med, når de læser en mappe:
   * de tæller ikke som kildefiler, men `Nullable` læses fra dem.
   */
  readonly projectExtensions: readonly string[];
  /** Løsnings- og pakkefiler (`.sln`, `.slnx`, `package.json`), som projekterne findes ud fra. */
  readonly solutionFiles: {
    readonly extensions: readonly string[];
    readonly names: readonly string[];
  };
  analyze(files: readonly SourceFile[]): Promise<CodeImportAnalysis>;
  /** Kaster, hvis ingen af filerne kan give et diagram; advarsler samles i resultatet. */
  import(files: readonly SourceFile[], options: CodeImportOptions): Promise<ImportResult>;
  /** Kilden et ER-diagram sidst blev læst fra, eller null hvis det ikke vides. */
  efSourceOf(document: DiagramDocument): 'context' | 'snapshot' | null;
  /**
   * Et klassediagrams valg: dem det husker nu (`current`), og dem det først blev importeret med
   * (`imported`). null hvis diagrammet ikke husker nogen.
   */
  classChoicesOf(
    document: DiagramDocument,
  ): { readonly current: CodeClassChoices; readonly imported: CodeClassChoices } | null;
  /**
   * Fletter koden ind i et eksisterende diagram. Kaster, hvis diagramtypen ikke kan opdateres
   * (ER- og klassediagrammer), eller hvis filerne ikke kan give et diagram.
   */
  update(
    current: DiagramDocument,
    files: readonly SourceFile[],
    options: CodeImportOptions,
    /** Klassediagram: nye valg. Udeladt: dem diagrammet husker. */
    choices?: CodeClassChoices,
  ): Promise<CodeUpdateResult>;
  /** Typerne i filerne og hvilke `options.filter` vælger til et klassediagram. */
  outline(files: readonly SourceFile[], options: CodeImportOptions): Promise<CodeOutline>;
}

export interface GeneratedFile {
  readonly path: string;
  readonly text: string;
}

/** Filerne en generator har lavet, og det den ikke kunne udtrykke (vises før eksport). */
export interface CodeGenerated {
  readonly files: readonly GeneratedFile[];
  readonly warnings: readonly string[];
}

/** En indstilling i eksportdialogen (til/fra eller et valg mellem værdier). */
export type CodeOption =
  | {
      readonly kind: 'boolean';
      readonly id: string;
      readonly label: string;
      readonly default: boolean;
    }
  | {
      readonly kind: 'text';
      readonly id: string;
      readonly label: string;
      readonly default: string;
    }
  | {
      readonly kind: 'choice';
      readonly id: string;
      readonly label: string;
      readonly default: string;
      readonly choices: readonly { readonly id: string; readonly label: string }[];
    };

/** En kodegenerator for en diagramtype (fx «C#» for klassediagrammer). */
export interface CodeGenerator {
  readonly id: string;
  readonly label: string;
  readonly diagramType: string;
  readonly options: readonly CodeOption[];
  /** Genererer filerne; `settings` er indstillingernes værdier pr. id. */
  generate(
    doc: DiagramDocument,
    settings: Readonly<Record<string, string | boolean>>,
    context?: CodeContext,
  ): CodeGenerated;
}

/** Det værten ved om dokumentet ud over selve diagrammet (fx filnavnet, hvis filen er gemt). */
export interface CodeContext {
  readonly fileName: string | null;
}

/** Eksport af kode: generatorerne for en diagramtype. */
export interface CodeExportService {
  generatorsFor(diagramType: string): readonly CodeGenerator[];
}
