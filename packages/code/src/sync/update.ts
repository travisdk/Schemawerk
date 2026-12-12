// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  CodeImportOptions,
  CodeLanguage,
  CodeUpdateResult,
  DiagramDocument,
  SourceFile,
} from '@schemawerk/core';
import { ER_TYPE_ID } from '@schemawerk/diagram-er';
import { UML_CLASS_TYPE_ID } from '@schemawerk/diagram-uml-class';
import { importClasses, importEf } from '../diagram-import';
import type { CodeModel } from '../model';
import { sourceOfDocument } from './mark';
import { classSettingsOf, type ClassSettings } from './mark-class';
import { mergeClass } from './merge-class';
import { mergeEr } from './merge-er';

/** «Opdater fra kode»: læs koden med de samme valg som ved importen, og flet den ind. */

const SYNTAX_KEEPS =
  'Some files have syntax errors, so nothing was removed from the diagram. Fix the errors and update again.';

/** Et klassediagram opdateres med valgene fra importen; uden mærker med standardvalgene. */
const classSettings = (current: DiagramDocument, options: CodeImportOptions): ClassSettings =>
  classSettingsOf(current) ?? {
    languages: options.languages,
    includePrivate: options.includePrivate,
    foldInherited: options.foldInherited === true,
    filter: options.filter ?? { focus: 'domain' },
  };

export const languagesFor = (
  current: DiagramDocument,
  options: CodeImportOptions,
): readonly CodeLanguage[] =>
  current.diagramType === ER_TYPE_ID ? ['csharp'] : classSettings(current, options).languages;

function updateEr(
  current: DiagramDocument,
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
): CodeUpdateResult {
  const efSource = options.efSource ?? sourceOfDocument(current) ?? undefined;
  const imported = importEf(
    model,
    files,
    { ...options, ...(efSource ? { efSource } : {}) },
    current.metadata.title,
  );
  const source = sourceOfDocument(imported.document) ?? undefined;
  const merged = mergeEr(current, imported.document, {
    keepRemoved: model.warnings.length > 0,
    ...(source ? { source } : {}),
  });
  return { ...merged, warnings: imported.warnings };
}

function updateClasses(
  current: DiagramDocument,
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
): CodeUpdateResult {
  const settings = classSettings(current, options);
  const imported = importClasses(
    model,
    files,
    { ...options, ...settings, target: 'class' },
    current.metadata.title,
  );
  const merged = mergeClass(current, imported.document, {
    keepRemoved: model.warnings.length > 0,
    settings,
  });
  return { ...merged, warnings: imported.warnings };
}

export function updateDocument(
  current: DiagramDocument,
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
): CodeUpdateResult {
  if (current.diagramType !== ER_TYPE_ID && current.diagramType !== UML_CLASS_TYPE_ID)
    throw new Error('Only ER diagrams and class diagrams can be updated from code.');
  const update = current.diagramType === ER_TYPE_ID ? updateEr : updateClasses;
  const result = update(current, model, files, options);
  const warnings = model.warnings.length > 0 ? [...result.warnings, SYNTAX_KEEPS] : result.warnings;
  return { ...result, warnings };
}
