// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from './model';
import type { ImportResult } from './diagram-type';

/**
 * Kontrakten for kode ↔ diagram. Editoren kender kun disse typer; implementeringen ligger i
 * `@schemawerk/code`, og værterne (web, desktop, kommandolinje) registrerer den ligesom eksemplerne.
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

export interface CodeImportOptions {
  readonly languages: readonly CodeLanguage[];
  /** Tag private (og private protected) medlemmer med. */
  readonly includePrivate: boolean;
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

export interface CodeImportService {
  readonly languages: readonly CodeLanguageInfo[];
  /**
   * Endelser på projektfiler (`csproj`, `props`, `targets`). Værterne tager dem med, når de læser en mappe:
   * de tæller ikke som kildefiler, men `Nullable` læses fra dem.
   */
  readonly projectExtensions: readonly string[];
  analyze(files: readonly SourceFile[]): Promise<CodeImportAnalysis>;
  /** Kaster, hvis ingen af filerne kan give et diagram; advarsler samles i resultatet. */
  import(files: readonly SourceFile[], options: CodeImportOptions): Promise<ImportResult>;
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
  ): CodeGenerated;
}

/** Eksport af kode: generatorerne for en diagramtype. */
export interface CodeExportService {
  generatorsFor(diagramType: string): readonly CodeGenerator[];
}
