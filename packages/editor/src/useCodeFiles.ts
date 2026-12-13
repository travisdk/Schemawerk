// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState } from 'react';
import type { CodeImportAnalysis, CodeImportService, SourceFile } from '@schemawerk/core';
import type { CodeChoice } from './CodeImportOptions';
import type { PlatformServices } from './platform';
import { groupOf, initialChoice, isProjectFile, NO_CHOICE, pickSourceFiles } from './code-choice';
import { focusKey, storeFocus } from './code-focus-store';
import { errorText } from './errors';
import { t } from './messages';

/** Filerne pr. mappe, og dem der skal læses. */
function useChosenFiles(
  service: CodeImportService,
  files: readonly SourceFile[],
  choice: CodeChoice,
) {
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
  return { groupCounts, chosen };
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
  const [location, setLocation] = useState<unknown>(undefined);

  const { groupCounts, chosen } = useChosenFiles(service, files, choice);

  const pick = async (mode: 'directory' | 'files') => {
    setError(null);
    try {
      const set = await pickSourceFiles(service, platform, mode);
      if (!set) return;
      await load(set.files, focusKey(set.files, set.root), set.location);
    } catch (e) {
      setError(errorText(e));
    }
  };

  /** Læs de valgte (eller medfølgende) filer og sæt valgene efter dem. */
  const load = async (next: readonly SourceFile[], nextKey: string, from?: unknown) => {
    setError(null);
    if (next.length === 0) {
      setError(t('code.noFiles'));
      return;
    }
    const found = await service.analyze(next);
    setFiles(next);
    setAnalysis(found);
    setKey(nextKey);
    setLocation(from);
    setChoice({ ...initialChoice(service, next, found, nextKey), ...preset });
  };

  const remember = () => {
    const { filter, includePrivate, foldInherited, target } = choice;
    if (key) storeFocus(key, { filter, includePrivate, foldInherited, target });
  };

  return {
    analysis,
    /** Nøglen for den valgte mappe. */
    folder: key,
    /** Hvor filerne kom fra (se SourceMemory); undefined når det ikke kan huskes. */
    location,
    setLocation,
    choice,
    setChoice,
    chosen,
    groupCounts,
    error,
    setError,
    pick,
    load,
    remember,
  };
}
