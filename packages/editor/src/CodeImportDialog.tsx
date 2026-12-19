// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, useState } from 'react';
import type {
  CodeImportOptions as CodeImportOptionsData,
  CodeImportService,
  ImportResult,
} from '@schemawerk/core';
import type { CodeChoice } from './CodeImportOptions';
import { CodeChoices } from './CodeChoices';
import { CodeImportActions } from './CodeImportActions';
import { CodeImportWarnings } from './CodeImportWarnings';
import { CodeSourceButtons } from './CodeSourceButtons';
import type { PlatformServices } from './platform';
import { errorText } from './errors';
import { useCodeFiles } from './useCodeFiles';
import { useCodeOutline } from './useCodeOutline';
import { t } from './messages';
import { Dialog } from './Dialog';

interface Props {
  readonly service: CodeImportService;
  readonly platform: PlatformServices;
  /** Indlæser resultatet; false hvis brugeren afviste at forlade det åbne dokument. */
  onImport(result: ImportResult, location: unknown): Promise<boolean>;
  onClose(): void;
  /** Advarsler fra en import, der er gennemført, før dialogen blev monteret igen. */
  readonly shownWarnings?: readonly string[] | null;
}

const importOptions = (choice: CodeChoice, target: 'class' | 'er'): CodeImportOptionsData => ({
  languages: [...choice.languages],
  includePrivate: choice.includePrivate,
  foldInherited: choice.foldInherited,
  hideBases: choice.hideBases,
  idReferences: choice.idReferences,
  hideForeignKeys: choice.hideForeignKeys,
  target,
  efSource: choice.efSource,
  ...(target === 'class' ? { filter: choice.filter } : {}),
});

// Over 60 linjer bevidst: komponenten er mest markup (to visninger i samme dialog); tilstanden og
// handlingerne hører sammen med den.
/** Vælg mappe eller filer, vælg hvad der skal med, og læs dem som et diagram. */
export function CodeImportDialog(props: Props) {
  const { service, platform, onImport, onClose, shownWarnings = null } = props;
  const titleId = useId();
  const [own, setWarnings] = useState<readonly string[] | null>(null);
  const warnings = shownWarnings ?? own;
  const [busy, setBusy] = useState(false);
  const code = useCodeFiles(service, platform);
  const { analysis, choice, chosen, error, setError, pick } = code;
  const canEr = Boolean(analysis?.hasDbContext) && choice.languages.has('csharp');
  const target = canEr ? choice.target : 'class';
  const { outline, error: outlineError } = useCodeOutline(service, chosen, { ...choice, target });
  const message = error ?? outlineError;

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await service.import(chosen, importOptions(choice, target));
      code.remember();
      if (!(await onImport(result, code.location))) return;
      if (result.warnings.length > 0) setWarnings(result.warnings);
      else onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog labelledBy={titleId} onClose={onClose}>
      <h2 id={titleId}>{t('code.title')}</h2>
      {warnings ? (
        <CodeImportWarnings warnings={warnings} />
      ) : (
        <>
          <p className="dmx-dialog-text">{t('code.intro')}</p>
          <CodeSourceButtons onPick={pick} />
          {analysis && (
            <CodeChoices
              service={service}
              code={code}
              canEr={canEr}
              target={target}
              outline={outline}
            />
          )}
          {message && (
            <p className="dmx-dialog-text" role="alert">
              {message}
            </p>
          )}
        </>
      )}
      <CodeImportActions
        done={Boolean(warnings)}
        disabled={
          busy || chosen.length === 0 || choice.languages.size === 0 || Boolean(outlineError)
        }
        onImport={() => void run()}
        onClose={onClose}
      />
    </Dialog>
  );
}
