// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  CodeClassChoices,
  CodeImportOptions,
  CodeLanguage,
  CodeUpdateResult,
  DiagramDocument,
  SourceFile,
} from '@schemawerk/core';
import { ER_TYPE_ID } from '@schemawerk/diagram-er';
import { UML_CLASS_TYPE_ID } from '@schemawerk/diagram-uml-class';
import { importEf } from '../diagram-import';
import type { CodeModel } from '../model';
import { sourceOfDocument } from './mark';
import { classChoicesOf } from './mark-class';
import { updateClasses } from './update-class';
import { mergeEr } from './merge-er';

/** «Opdater fra kode»: læs koden med de samme valg som ved importen, og flet den ind. */

const SYNTAX_KEEPS =
  'Some files have syntax errors, so nothing was removed from the diagram. Fix the errors and update again.';

export const languagesFor = (
  current: DiagramDocument,
  options: CodeImportOptions,
  chosen?: CodeClassChoices,
): readonly CodeLanguage[] =>
  current.diagramType === ER_TYPE_ID
    ? ['csharp']
    : // Også de gamle sprog læses, så ændringer i koden kan skilles fra nye valg.
      [
        ...new Set([
          ...(chosen?.languages ?? []),
          ...(classChoicesOf(current)?.current.languages ?? options.languages),
        ]),
      ];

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

export function updateDocument(
  current: DiagramDocument,
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
  chosen?: CodeClassChoices,
): CodeUpdateResult {
  if (current.diagramType !== ER_TYPE_ID && current.diagramType !== UML_CLASS_TYPE_ID)
    throw new Error('Only ER diagrams and class diagrams can be updated from code.');
  const result =
    current.diagramType === ER_TYPE_ID
      ? updateEr(current, model, files, options)
      : updateClasses(current, model, files, options, chosen);
  const warnings = model.warnings.length > 0 ? [...result.warnings, SYNTAX_KEEPS] : result.warnings;
  return { ...result, warnings };
}
