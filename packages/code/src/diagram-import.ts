// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeImportOptions, ImportResult, SourceFile } from '@schemawerk/core';
import { modelToDocument } from '@schemawerk/diagram-er';
import { applyBases } from '@schemawerk/diagram-uml-class';
import { buildClassDiagram } from './class-diagram';
import { buildEfModel, createEnv, hasDbContext } from './efcore';
import { nullableResolver } from './efcore-nullable';
import { buildSnapshotModel, hasModelSnapshot } from './efcore-snapshot';
import { selectTypes } from './focus/select';
import type { CodeModel } from './model';
import { readProjectNullable } from './msbuild';
import { markDocument } from './sync/mark';
import { markClassDocument } from './sync/mark-class';

/** Diagrammet af en læst kodemodel: ER efter EF Core, eller klasser efter fokus. Mærket til opdatering. */

const SNAPSHOT_DEFAULT =
  'The files contain a ModelSnapshot, the most precise source, so it was read instead of the DbContext. Choose the DbContext to read that instead.';
const NULLABLE_GUESSED =
  'No project file (.csproj) was found for the selected files, so nullable reference types were guessed from the code. Include the project file (or the folder with it) to read the Nullable setting from it.';

/** ER-diagram af EF Core-modellen: ModelSnapshot er forvalgt, når filerne har en. */
export function importEf(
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

const NOTHING_SELECTED =
  'The chosen focus and filters leave no types. Choose another focus or include more.';

/** Klassediagrammet af de typer, fokus og filtre vælger. */
export function importClasses(
  model: CodeModel,
  files: readonly SourceFile[],
  options: CodeImportOptions,
  title: string,
): ImportResult {
  const { selected, warnings, focus } = selectTypes(model.types, files, options.filter ?? {});
  if (selected.size === 0) throw new Error([NOTHING_SELECTED, ...warnings].join(' '));
  const diagram = buildClassDiagram(
    model.types.filter((t) => selected.has(t)),
    {
      includePrivate: options.includePrivate,
      foldInherited: options.foldInherited === true,
      idReferences: options.idReferences ?? 'association',
      hideForeignKeys: options.hideForeignKeys !== false,
      model: model.types,
      title,
    },
  );
  const marked = markClassDocument(diagram.document, {
    languages: options.languages,
    includePrivate: options.includePrivate,
    foldInherited: options.foldInherited === true,
    hideBases: options.hideBases === true,
    idReferences: options.idReferences ?? 'association',
    hideForeignKeys: options.hideForeignKeys !== false,
    // Det brugte fokus huskes, så en senere ændring af standarden ikke flytter diagrammet.
    filter: { ...options.filter, focus },
  });
  const document = options.hideBases === true ? applyBases(marked, true) : marked;
  return {
    document,
    warnings: [...model.warnings, ...warnings, ...diagram.warnings],
  };
}
