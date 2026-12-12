// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, useState } from 'react';
import type { CodeImportService, ImportResult } from '@schemawerk/core';
import { CodeImportOptions } from './CodeImportOptions';
import { CodeImportWarnings } from './CodeImportWarnings';
import { CodeSourceButtons } from './CodeSourceButtons';
import type { PlatformServices } from './platform';
import { errorText } from './errors';
import { t } from './messages';
import { Dialog } from './Dialog';
import { useCodeFiles } from './useCodeFiles';

interface Props {
  readonly service: CodeImportService;
  readonly platform: PlatformServices;
  /** Indlæser resultatet; false hvis brugeren afviste at forlade det åbne dokument. */
  onImport(result: ImportResult): Promise<boolean>;
  onClose(): void;
  /** Advarsler fra en import, der er gennemført, før dialogen blev monteret igen. */
  readonly shownWarnings?: readonly string[] | null;
}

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
  const { analysis, choice, setChoice, chosen, groupCounts, error, setError, pick } = code;
  const canEr = Boolean(analysis?.hasDbContext) && choice.languages.has('csharp');

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await service.import(chosen, {
        languages: [...choice.languages],
        includePrivate: choice.includePrivate,
        target: canEr ? choice.target : 'class',
        efSource: choice.efSource,
      });
      if (!(await onImport(result))) return;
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
            <CodeImportOptions
              service={service}
              analysis={analysis}
              choice={choice}
              groupCounts={groupCounts}
              canEr={canEr}
              onChange={setChoice}
            />
          )}
          {error && (
            <p className="dmx-dialog-text" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <div className="dmx-dialog-actions">
        <span className="dmx-spacer" />
        <button type="button" className="dmx-button" onClick={onClose}>
          {warnings ? t('code.close') : t('import.cancel')}
        </button>
        {!warnings && (
          <button
            type="button"
            className="dmx-button dmx-primary"
            disabled={busy || chosen.length === 0 || choice.languages.size === 0}
            onClick={() => void run()}
          >
            {t('import.import')}
          </button>
        )}
      </div>
    </Dialog>
  );
}
