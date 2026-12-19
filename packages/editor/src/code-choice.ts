// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeImportAnalysis, CodeImportService, SourceFile } from '@schemawerk/core';
import type { CodeChoice } from './CodeImportOptions';
import { loadFocus } from './code-focus-store';
import type { PlatformServices } from './platform';

/** Gruppen en fil hører til: den første mappe, ellers filen selv. */
export const groupOf = (path: string) => (path.includes('/') ? path.split('/')[0] : path) ?? path;

/** Projektfiler (`.csproj`, `Directory.Build.props` …) er ingen mappe at vælge fra; de følger altid med. */
export const isProjectFile = (path: string, extensions: readonly string[]) =>
  extensions.includes(path.split('.').pop()?.toLowerCase() ?? '') ||
  /(\.slnx?|(^|\/)package\.json)$/i.test(path);

export const NO_CHOICE: CodeChoice = {
  groups: new Set(),
  languages: new Set(),
  includePrivate: false,
  foldInherited: false,
  hideBases: false,
  idReferences: 'association',
  hideForeignKeys: true,
  target: 'class',
  efSource: 'context',
  // Uden et fokus vælger importen: datamodellen når der er en, ellers domænemodellen.
  filter: {},
};

export function initialChoice(
  service: CodeImportService,
  files: readonly SourceFile[],
  found: CodeImportAnalysis,
  key: string,
): CodeChoice {
  const sources = files.filter((f) => !isProjectFile(f.path, service.projectExtensions));
  const remembered = loadFocus(key);
  // En husket datamodel, der ikke længere findes, ville kun give en fejl.
  const { focus, ...rest } = remembered?.filter ?? {};
  const lost = focus === 'ef' && !found.hasDbContext;
  return {
    ...NO_CHOICE,
    ...remembered,
    filter: lost || !focus ? rest : { ...rest, focus },
    efSource: found.hasModelSnapshot ? 'snapshot' : 'context',
    groups: new Set(sources.map((f) => groupOf(f.path))),
    languages: new Set(service.languages.filter((l) => found.files[l.id] > 0).map((l) => l.id)),
  };
}

/** Lad brugeren vælge en mappe eller filer med kode (og projektfiler). */
export function sourceRequest(service: CodeImportService) {
  const extensions = [
    ...service.languages.flatMap((l) => l.extensions),
    ...service.projectExtensions,
    ...service.solutionFiles.extensions,
  ];
  return { extensions, names: service.solutionFiles.names };
}

export function pickSourceFiles(
  service: CodeImportService,
  platform: PlatformServices,
  mode: 'directory' | 'files',
) {
  return platform.openSourceFiles?.({ mode, ...sourceRequest(service) });
}
