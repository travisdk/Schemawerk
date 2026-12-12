// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  type CodeImportAnalysis,
  type CodeImportOptions,
  type CodeImportService,
  type CodeLanguage,
  type CodeLanguageInfo,
  type CodeUpdateResult,
  type DiagramDocument,
  type CodeOutline,
  type ImportResult,
  type SourceFile,
} from '@schemawerk/core';
import { ER_TYPE_ID, modelToDocument } from '@schemawerk/diagram-er';
import { buildClassDiagram } from './class-diagram';
import { parseCSharp } from './csharp';
import { buildEfModel, createEnv, hasDbContext } from './efcore';
import { nullableResolver } from './efcore-nullable';
import { buildSnapshotModel, hasModelSnapshot } from './efcore-snapshot';
import { selectTypes, type Selection } from './focus/select';
import { PROJECT_EXTENSIONS, readProjectNullable } from './msbuild';
import { markDocument, sourceOfDocument } from './sync/mark';
import { mergeEr } from './sync/merge-er';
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

const SNAPSHOT_DEFAULT =
  'The files contain a ModelSnapshot, the most precise source, so it was read instead of the DbContext. Choose the DbContext to read that instead.';
const NULLABLE_GUESSED =
  'No project file (.csproj) was found for the selected files, so nullable reference types were guessed from the code. Include the project file (or the folder with it) to read the Nullable setting from it.';

/** ER-diagram af EF Core-modellen: ModelSnapshot er forvalgt, når filerne har en. */
function importEf(
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
  title: string,
): ImportResult {
  const warnings: string[] = [...model.warnings];
  const snapshots = hasModelSnapshot(model.types);
  const source = options.efSource ?? (snapshots ? 'snapshot' : 'context');
  if (options.efSource === undefined && snapshots && hasDbContext(model.types))
    warnings.push(SNAPSHOT_DEFAULT);
  const nullable = nullableResolver(
    model.types,
    readProjectNullable(files, (w) => warnings.push(w)),
  );
  const ef =
    source === 'snapshot'
      ? buildSnapshotModel(
          model.types,
          createEnv(model.types, (w) => warnings.push(w), nullable),
          title,
        )
      : buildEfModel(model.types, title, nullable);
  if (!ef && source === 'snapshot')
    throw new Error('No ModelSnapshot was found in the selected files.');
  if (!ef)
    throw new Error('No class derived from DbContext was found, so there is no EF Core model.');
  warnings.push(...ef.warnings);
  if (nullable.guessed()) warnings.push(NULLABLE_GUESSED);
  return { document: markDocument(modelToDocument(ef.model), source), warnings };
}

const SYNTAX_KEEPS =
  'Some files have syntax errors, so nothing was removed from the diagram. Fix the errors and update again.';

/** Fletter EF Core-modellen i koden ind i et ER-diagram. */
function updateEr(
  current: DiagramDocument,
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
): CodeUpdateResult {
  if (current.diagramType !== ER_TYPE_ID)
    throw new Error('Only ER diagrams can be updated from code.');
  const efSource = options.efSource ?? sourceOfDocument(current) ?? undefined;
  const imported = importEf(
    model,
    files,
    { ...options, ...(efSource ? { efSource } : {}) },
    current.metadata.title,
  );
  const partial = model.warnings.length > 0;
  const source = sourceOfDocument(imported.document) ?? undefined;
  const { document, changes } = mergeEr(current, imported.document, {
    keepRemoved: partial,
    ...(source ? { source } : {}),
  });
  const warnings = partial ? [...imported.warnings, SYNTAX_KEEPS] : imported.warnings;
  return { document, changes, warnings };
}

const NOTHING_SELECTED =
  'The chosen focus and filters leave no types. Choose another focus or include more.';

/** Klassediagrammet af de typer, fokus og filtre vælger. */
function importClasses(
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
  title: string,
): ImportResult {
  const { selected, warnings } = selectTypes(model.types, files, options.filter ?? {});
  if (selected.size === 0) throw new Error([NOTHING_SELECTED, ...warnings].join(' '));
  const diagram = buildClassDiagram(
    model.types.filter((t) => selected.has(t)),
    {
      includePrivate: options.includePrivate,
      foldInherited: options.foldInherited === true,
      model: model.types,
      title,
    },
  );
  return {
    document: diagram.document,
    warnings: [...model.warnings, ...warnings, ...diagram.warnings],
  };
}

function outlineOf({ infos, selected, layout, warnings }: Selection): CodeOutline {
  return {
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
    async update(current, files, options): Promise<CodeUpdateResult> {
      const model = readModel(await getParser(), files, options.languages);
      return updateEr(current, model, files, options);
    },
  };
}
