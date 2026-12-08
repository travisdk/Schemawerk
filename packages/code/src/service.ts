// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  type CodeImportAnalysis,
  type CodeImportOptions,
  type CodeImportService,
  type CodeLanguage,
  type CodeLanguageInfo,
  type ImportResult,
  type SourceFile,
} from '@schemawerk/core';
import { modelToDocument } from '@schemawerk/diagram-er';
import { buildClassDiagram } from './class-diagram';
import { parseCSharp } from './csharp';
import { buildEfModel, createEnv, hasDbContext } from './efcore';
import { buildSnapshotModel, hasModelSnapshot } from './efcore-snapshot';
import type { CodeModel, CodeType } from './model';
import { parseTypeScript } from './typescript';
import { createCodeParser, type CodeParser, type WasmLoader } from './wasm';

export const LANGUAGES: readonly CodeLanguageInfo[] = [
  { id: 'csharp', label: 'C#', extensions: ['cs'] },
  { id: 'typescript', label: 'TypeScript', extensions: ['ts', 'tsx', 'mts', 'cts'] },
];

const IGNORED = /(^|\/)(node_modules|bin|obj|\.git|dist|build)\//;

/** Sproget en fil skal læses som (efter endelsen), eller null. Erklæringsfiler (.d.ts) springes over. */
export function languageOf(path: string): CodeLanguage | null {
  if (IGNORED.test(path) || /\.d\.[cm]?ts$/.test(path)) return null;
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return LANGUAGES.find((l) => l.extensions.includes(ext))?.id ?? null;
}

/** Læser filerne til en kodemodel; syntaksfejl bliver til advarsler, og det der kan læses bevares. */
export function readModel(
  parser: CodeParser,
  files: readonly SourceFile[],
  languages: readonly CodeLanguage[],
): CodeModel {
  const types: CodeType[] = [];
  const warnings: string[] = [];
  const fileCount: Record<CodeLanguage, number> = { csharp: 0, typescript: 0 };
  for (const file of files) {
    const language = languageOf(file.path);
    if (!language || !languages.includes(language)) continue;
    fileCount[language]++;
    try {
      const { root, hasErrors } = parser.parse(language, file.text);
      if (hasErrors)
        warnings.push(`${file.path} has syntax errors; only the code that could be read was used.`);
      types.push(
        ...(language === 'csharp'
          ? parseCSharp(root, file.path)
          : parseTypeScript(root, file.path)),
      );
    } catch (error) {
      warnings.push(`${file.path} could not be read: ${(error as Error).message}`);
    }
  }
  return { types, warnings, fileCount };
}

const titleOf = (files: readonly SourceFile[]) => {
  const first = files[0]?.path.split('/')[0] ?? '';
  return first && !first.includes('.') ? first : 'Imported code';
};

/** Kodeimport med web-tree-sitter; `load` leverer wasm-filerne fra værtens build. */
export function createCodeImportService(load: WasmLoader): CodeImportService {
  let parser: Promise<CodeParser> | null = null;
  const getParser = () => (parser ??= createCodeParser(load));
  const all = LANGUAGES.map((l) => l.id);
  return {
    languages: LANGUAGES,
    async analyze(files): Promise<CodeImportAnalysis> {
      const model = readModel(await getParser(), files, all);
      return {
        files: model.fileCount,
        hasDbContext: hasDbContext(model.types),
        hasModelSnapshot: hasModelSnapshot(model.types),
      };
    },
    async import(files, options: CodeImportOptions): Promise<ImportResult> {
      const model = readModel(await getParser(), files, options.languages);
      if (model.types.length === 0)
        throw new Error('No classes, interfaces or enums were found in the selected files.');
      const title = titleOf(files);
      if (options.target === 'er') {
        const warnings: string[] = [];
        const snapshot =
          options.efSource === 'snapshot'
            ? buildSnapshotModel(
                model.types,
                createEnv(model.types, (w) => warnings.push(w)),
                title,
              )
            : null;
        if (options.efSource === 'snapshot' && !snapshot)
          throw new Error('No ModelSnapshot was found in the selected files.');
        const ef = snapshot ?? buildEfModel(model.types, title);
        if (!ef)
          throw new Error(
            'No class derived from DbContext was found, so there is no EF Core model.',
          );
        return {
          document: modelToDocument(ef.model),
          warnings: [...model.warnings, ...ef.warnings],
        };
      }
      const diagram = buildClassDiagram(model.types, {
        includePrivate: options.includePrivate,
        title,
      });
      return { document: diagram.document, warnings: [...model.warnings, ...diagram.warnings] };
    },
  };
}
