// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeImportService, CodeOutline } from '@schemawerk/core';
import { CodeFocusPanel } from './CodeFocusPanel';
import { CodeFolderList } from './CodeFolderList';
import { CodeImportOptions } from './CodeImportOptions';
import type { useCodeFiles } from './useCodeFiles';

/** Valgene efter at kilden er læst: sprog og diagram, og derefter mapper (ER) eller fokus (klasser). */
export function CodeChoices({
  service,
  code,
  canEr,
  target,
  outline,
}: {
  readonly service: CodeImportService;
  readonly code: ReturnType<typeof useCodeFiles>;
  readonly canEr: boolean;
  readonly target: 'class' | 'er';
  readonly outline: CodeOutline | null;
}) {
  const { analysis, choice, setChoice, groupCounts } = code;
  if (!analysis) return null;
  return (
    <>
      <CodeImportOptions
        service={service}
        analysis={analysis}
        choice={choice}
        canEr={canEr}
        onChange={setChoice}
      />
      {target === 'er' && (
        <CodeFolderList choice={choice} groupCounts={groupCounts} onChange={setChoice} />
      )}
      {outline && (
        <CodeFocusPanel
          outline={outline}
          filter={choice.filter}
          hasDbContext={analysis.hasDbContext}
          onChange={(filter) => setChoice({ ...choice, filter })}
        />
      )}
    </>
  );
}
