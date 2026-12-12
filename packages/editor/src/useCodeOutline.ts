// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useState } from 'react';
import type { CodeImportService, CodeOutline, SourceFile } from '@schemawerk/core';
import type { CodeChoice } from './CodeImportOptions';
import { errorText } from './errors';

/** Hvad de aktuelle valg vil tage med; beregnes igen, når et valg ændres. */
export function useCodeOutline(
  service: CodeImportService,
  files: readonly SourceFile[],
  choice: CodeChoice,
) {
  const [outline, setOutline] = useState<CodeOutline | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { languages, filter, target, includePrivate } = choice;
  useEffect(() => {
    if (target !== 'class' || files.length === 0 || languages.size === 0) {
      setOutline(null);
      return;
    }
    let stale = false;
    const options = { languages: [...languages], includePrivate, target, filter };
    service.outline(files, options).then(
      (next) => {
        if (stale) return;
        setOutline(next);
        setError(null);
      },
      (e: unknown) => {
        if (stale) return;
        setOutline(null);
        setError(errorText(e));
      },
    );
    return () => {
      stale = true;
    };
  }, [service, files, languages, filter, target, includePrivate]);
  return { outline, error };
}
