// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  CodeChange,
  CodeClassChoices,
  CodeImportOptions,
  CodeUpdateResult,
  DiagramDocument,
  SourceFile,
} from '@schemawerk/core';
import { displayName } from '../class-diagram';
import { importClasses } from '../diagram-import';
import type { CodeModel } from '../model';
import { sameChoices } from './choices';
import { classChoicesOf } from './mark-class';
import { mergeClass } from './merge-class';

/**
 * Opdatering af et klassediagram. Ændres valgene, deles ændringerne efter årsag: det koden alene
 * ville have givet (med de gamle valg), og det de nye valg giver oveni.
 */

const keyOf = (c: CodeChange) => `${c.kind} ${c.element} ${c.name}`;

export function updateClasses(
  current: DiagramDocument,
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
  chosen?: CodeClassChoices,
): CodeUpdateResult {
  const saved = classChoicesOf(current);
  const before: CodeClassChoices = saved?.current ?? {
    languages: options.languages,
    includePrivate: options.includePrivate,
    foldInherited: options.foldInherited === true,
    filter: options.filter ?? { focus: 'domain' },
  };
  // Valg der betyder det samme som de huskede, ændrer ingenting, heller ikke mærkerne.
  const changed =
    chosen !== undefined &&
    !sameChoices(
      { ...chosen, filter: { focus: before.filter.focus ?? 'domain', ...chosen.filter } },
      before,
    );
  // Uden et angivet fokus beholdes diagrammets.
  const focus = chosen?.filter.focus ?? before.filter.focus ?? 'domain';
  const settings = changed ? { ...chosen, filter: { ...chosen.filter, focus } } : before;
  const inCode = new Set(model.types.map((t) => `${t.namespace}.${displayName(t)}`));
  const merge = (choices: CodeClassChoices) => {
    const languages = new Set(choices.languages);
    const imported = importClasses(
      { ...model, types: model.types.filter((t) => languages.has(t.language)) },
      files,
      { ...options, ...choices, target: 'class' },
      current.metadata.title,
    );
    const merged = mergeClass(current, imported.document, {
      keepRemoved: model.warnings.length > 0,
      settings: choices,
      imported: saved?.imported ?? before,
      inCode,
    });
    return { ...merged, warnings: imported.warnings };
  };
  const result = merge(settings);
  if (!changed) return result;
  let fromCode: readonly CodeChange[] = [];
  try {
    fromCode = merge(before).changes;
  } catch {
    // De gamle valg giver ikke længere nogen typer; så skyldes alt de nye.
  }
  const code = new Set(fromCode.map(keyOf));
  return {
    ...result,
    changes: result.changes.map((c) => (code.has(keyOf(c)) ? c : { ...c, cause: 'choices' })),
    choicesChanged: true,
  };
}
