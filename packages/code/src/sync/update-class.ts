// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  allElements,
  type CodeChange,
  type CodeClassChoices,
  type CodeImportOptions,
  type CodeUpdateResult,
  type DiagramDocument,
  type SourceFile,
} from '@schemawerk/core';
import { applyBases, hasHiddenBases } from '@schemawerk/diagram-uml-class';
import { displayName } from '../class-diagram';
import { importClasses } from '../diagram-import';
import type { CodeModel } from '../model';
import { relationChoices, sameChoices } from './choices';
import { classChoicesOf } from './mark-class';
import { mergeClass } from './merge-class';

/**
 * Opdatering af et klassediagram. Ændres valgene, deles ændringerne efter årsag: det koden alene
 * ville have givet (med de gamle valg), og det de nye valg giver oveni.
 */

const keyOf = (c: CodeChange) => `${c.kind} ${c.element} ${c.name}`;

/** Alle elementer, også de skjulte, så en skjult basisklasse kan matches med koden. */
function withAllElements(doc: DiagramDocument): DiagramDocument {
  const { hidden: _hidden, ...rest } = doc;
  const all = allElements(doc);
  return { ...rest, nodes: [...all.nodes], edges: [...all.edges] };
}

export function updateClasses(
  current: DiagramDocument,
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
  chosen?: CodeClassChoices,
): CodeUpdateResult {
  const saved = classChoicesOf(current);
  // Skjulte basisklasser følger diagrammets tilstand, også hvis den er ændret siden importen.
  const before: CodeClassChoices = {
    ...(saved?.current ?? {
      languages: options.languages,
      includePrivate: options.includePrivate,
      foldInherited: options.foldInherited === true,
      ...relationChoices(options),
      filter: options.filter ?? { focus: 'domain' },
    }),
    hideBases: hasHiddenBases(current),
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
  const flat = withAllElements(current);
  const merge = (choices: CodeClassChoices) => {
    const languages = new Set(choices.languages);
    // Uden skjulning her, så de skjulte basisklasser stadig findes i koden for mergeClass.
    const imported = importClasses(
      { ...model, types: model.types.filter((t) => languages.has(t.language)) },
      files,
      { ...options, ...choices, hideBases: false, target: 'class' },
      current.metadata.title,
    );
    const merged = mergeClass(flat, imported.document, {
      keepRemoved: model.warnings.length > 0,
      settings: choices,
      imported: saved?.imported ?? before,
      inCode,
    });
    // Med samme tilstand arrangeres der ikke igen, så det brugeren har placeret, bliver stående.
    const hide = choices.hideBases === true;
    const document = applyBases(merged.document, hide, hasHiddenBases(current) !== hide);
    return { ...merged, document, warnings: imported.warnings };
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
