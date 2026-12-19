// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import {
  replaceDocument,
  type CodeImportService,
  type CodeUpdateResult,
  type SourceFile,
} from '@schemawerk/core';
import type { CodeChoice } from './CodeImportOptions';
import { errorText } from './errors';
import { t } from './messages';
import type { EditorStore } from './store';

/** Beregner opdateringen fra koden og anvender den som ét fortrydeligt trin. */
export function useCodeUpdate(
  store: EditorStore,
  service: CodeImportService,
  onError: (message: string | null) => void,
) {
  const [result, setResult] = useState<CodeUpdateResult | null>(null);
  const [busy, setBusy] = useState(false);

  const preview = async (files: readonly SourceFile[], choice: CodeChoice) => {
    setBusy(true);
    onError(null);
    try {
      const { doc, type } = store.getState();
      const { includePrivate, foldInherited, hideBases, filter, efSource } = choice;
      const { idReferences, hideForeignKeys } = choice;
      const languages = [...choice.languages];
      const er = type.id === 'er';
      const next = await service.update(
        doc,
        files,
        { languages, includePrivate: false, target: er ? 'er' : 'class', efSource },
        er
          ? undefined
          : {
              languages,
              includePrivate,
              foldInherited,
              hideBases,
              idReferences,
              hideForeignKeys,
              filter,
            },
      );
      setResult(next);
      return next;
    } catch (e) {
      onError(errorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const apply = () => {
    if (!result) return false;
    const command = replaceDocument(result.document, t('command.codeUpdate'));
    return store.getState().dispatch({ command });
  };

  return { result, busy, preview, apply, reset: () => setResult(null) };
}
