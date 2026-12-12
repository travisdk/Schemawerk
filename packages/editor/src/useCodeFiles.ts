// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState } from 'react';
import type { CodeImportAnalysis, CodeImportService, SourceFile } from '@schemawerk/core';
import type { CodeChoice } from './CodeImportOptions';
import type { PlatformServices } from './platform';
import { focusKey, loadFocus, storeFocus } from './code-focus-store';
import { errorText } from './errors';
import { t } from './messages';

/** Gruppen en fil hører til: den første mappe, ellers filen selv. */
const groupOf = (path: string) => (path.includes('/') ? path.split('/')[0] : path) ?? path;

/** Projektfiler (`.csproj`, `Directory.Build.props` …) er ingen mappe at vælge fra; de følger altid med. */
const isProjectFile = (path: string, extensions: readonly string[]) =>
  extensions.includes(path.split('.').pop()?.toLowerCase() ?? '') ||
  /(\.slnx?|(^|\/)package\.json)$/i.test(path);

const NO_CHOICE: CodeChoice = {
  groups: new Set(),
  languages: new Set(),
  includePrivate: false,
  foldInherited: false,
  target: 'class',
  efSource: 'context',
  filter: { focus: 'domain' },
};

function initialChoice(
  service: CodeImportService,
  files: readonly SourceFile[],
  found: CodeImportAnalysis,
  key: string,
): CodeChoice {
  const sources = files.filter((f) => !isProjectFile(f.path, service.projectExtensions));
  return {
    ...NO_CHOICE,
    ...loadFocus(key),
    efSource: found.hasModelSnapshot ? 'snapshot' : 'context',
    groups: new Set(sources.map((f) => groupOf(f.path))),
    languages: new Set(service.languages.filter((l) => found.files[l.id] > 0).map((l) => l.id)),
  };
}

/** Valg af mappe eller filer til kodeimport og -opdatering, og hvad der skal med. */
export function useCodeFiles(
  service: CodeImportService,
  platform: PlatformServices,
  /**
   * Valg der går forud for de huskede: opdatering gælder altid ER-diagrammet og den kilde, det
   * allerede er læst fra.
   */
  preset: Partial<CodeChoice> = {},
) {
  const [key, setKey] = useState('');
  const [files, setFiles] = useState<readonly SourceFile[]>([]);
  const [analysis, setAnalysis] = useState<CodeImportAnalysis | null>(null);
  const [choice, setChoice] = useState<CodeChoice>(NO_CHOICE);
  const [error, setError] = useState<string | null>(null);

  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of files)
      if (!isProjectFile(f.path, service.projectExtensions))
        counts.set(groupOf(f.path), (counts.get(groupOf(f.path)) ?? 0) + 1);
    return counts;
  }, [files, service.projectExtensions]);
  // Klassediagrammet vælger i træet; mappevalget gælder ER-diagrammet.
  const chosen = useMemo(
    () =>
      choice.target === 'class'
        ? files
        : files.filter(
            (f) =>
              choice.groups.has(groupOf(f.path)) ||
              isProjectFile(f.path, service.projectExtensions),
          ),
    [files, choice.target, choice.groups, service.projectExtensions],
  );

  const pick = async (mode: 'directory' | 'files') => {
    setError(null);
    try {
      const extensions = [
        ...service.languages.flatMap((l) => l.extensions),
        ...service.projectExtensions,
        ...service.solutionFiles.extensions,
      ];
      const names = service.solutionFiles.names;
      const set = await platform.openSourceFiles?.({ mode, extensions, names });
      if (!set) return;
      if (set.files.length === 0) {
        setError(t('code.noFiles'));
        return;
      }
      const found = await service.analyze(set.files);
      setFiles(set.files);
      setAnalysis(found);
      const nextKey = focusKey(set.files, set.root);
      setKey(nextKey);
      setChoice({ ...initialChoice(service, set.files, found, nextKey), ...preset });
    } catch (e) {
      setError(errorText(e));
    }
  };

  const remember = () => {
    const { filter, includePrivate, foldInherited, target } = choice;
    if (key) storeFocus(key, { filter, includePrivate, foldInherited, target });
  };

  return { analysis, choice, setChoice, chosen, groupCounts, error, setError, pick, remember };
}
