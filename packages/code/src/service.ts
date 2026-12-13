// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  type CodeImportAnalysis,
  type CodeImportOptions,
  type CodeImportService,
  type CodeLanguage,
  type CodeLanguageInfo,
  type CodeUpdateResult,
  type CodeOutline,
  type ImportResult,
  type SourceFile,
} from '@schemawerk/core';
import { parseCSharp } from './csharp';
import { importClasses, importEf } from './diagram-import';
import { hasDbContext } from './efcore';
import { hasModelSnapshot } from './efcore-snapshot';
import { selectTypes, type Selection } from './focus/select';
import { PROJECT_EXTENSIONS } from './msbuild';
import { sourceOfDocument } from './sync/mark';
import { classChoicesOf } from './sync/mark-class';
import { languagesFor, updateDocument } from './sync/update';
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

function outlineOf(selection: Selection): CodeOutline {
  const { infos, selected, layout, warnings, focus, hasEfModel } = selection;
  return {
    focus,
    hasEfModel,
    types: infos.map((i) => ({
      name: i.type.name,
      path: i.path,
      role: i.role,
      selected: selected.has(i.type),
    })),
    projects: [...new Set(infos.map((i) => i.project.name))].sort(),
    solution: layout.solution,
    warnings,
  };
}

/** Kodeimport med web-tree-sitter; `load` leverer wasm-filerne fra værtens build. */
export function createCodeImportService(load: WasmLoader): CodeImportService {
  let parser: Promise<CodeParser> | null = null;
  const getParser = () => (parser ??= createCodeParser(load));
  const all = LANGUAGES.map((l) => l.id);
  // Dialogen spørger om udvælgelsen ved hvert valg; filerne parses kun én gang.
  const parsed = new WeakMap<readonly SourceFile[], Map<string, CodeModel>>();
  const read = async (files: readonly SourceFile[], languages: readonly CodeLanguage[]) => {
    const byLanguage = parsed.get(files) ?? new Map<string, CodeModel>();
    parsed.set(files, byLanguage);
    const key = [...languages].sort().join();
    const model = byLanguage.get(key) ?? readModel(await getParser(), files, languages);
    byLanguage.set(key, model);
    return model;
  };
  return {
    languages: LANGUAGES,
    projectExtensions: PROJECT_EXTENSIONS,
    solutionFiles: { extensions: ['sln', 'slnx'], names: ['package.json'] },
    async analyze(files): Promise<CodeImportAnalysis> {
      const model = readModel(await getParser(), files, all);
      return {
        files: model.fileCount,
        hasDbContext: hasDbContext(model.types),
        hasModelSnapshot: hasModelSnapshot(model.types),
      };
    },
    async outline(files, options): Promise<CodeOutline> {
      const model = await read(files, options.languages);
      return outlineOf(selectTypes(model.types, files, options.filter ?? {}));
    },
    async import(files, options: CodeImportOptions): Promise<ImportResult> {
      const model = await read(files, options.languages);
      if (model.types.length === 0)
        throw new Error('No classes, interfaces or enums were found in the selected files.');
      const title = titleOf(files);
      if (options.target === 'er') return importEf(model, files, options, title);
      return importClasses(model, files, options, title);
    },
    efSourceOf: sourceOfDocument,
    classChoicesOf,
    async update(current, files, options, choices): Promise<CodeUpdateResult> {
      const languages = languagesFor(current, options, choices);
      const model = readModel(await getParser(), files, languages);
      return updateDocument(current, model, files, { ...options, languages }, choices);
    },
  };
}
