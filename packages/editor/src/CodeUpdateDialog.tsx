// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId } from 'react';
import type { CodeImportService } from '@schemawerk/core';
import { CodeChangeList } from './CodeChangeList';
import { CodeSourceButtons } from './CodeSourceButtons';
import { CodeUpdateOptions } from './CodeUpdateOptions';
import { Dialog } from './Dialog';
import { t } from './messages';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';
import { useCodeFiles } from './useCodeFiles';
import { useCodeUpdate } from './useCodeUpdate';

interface Props {
  readonly store: EditorStore;
  readonly service: CodeImportService;
  readonly platform: PlatformServices;
  onClose(): void;
}

/** Vælg koden, se hvad der er ændret, og opdatér diagrammet. */
export function CodeUpdateDialog({ store, service, platform, onClose }: Props) {
  const titleId = useId();
  const efSource = service.efSourceOf(store.getState().doc);
  const code = useCodeFiles(service, platform, {
    target: 'er',
    ...(efSource ? { efSource } : {}),
  });
  const update = useCodeUpdate(store, service, code.setError);
  const { result } = update;
  const hasChanges = Boolean(result && result.changes.length > 0);
  const pick = (mode: 'directory' | 'files') => {
    update.reset();
    return code.pick(mode);
  };
  return (
    <Dialog labelledBy={titleId} onClose={onClose}>
      <h2 id={titleId}>{t('code.updateTitle')}</h2>
      <p className="dmx-dialog-text">{t('code.updateIntro')}</p>
      <CodeSourceButtons onPick={pick} />
      {code.analysis && !result && <CodeUpdateOptions code={code} />}
      {result && <CodeChangeList changes={result.changes} warnings={result.warnings} />}
      {code.error && (
        <p className="dmx-dialog-text" role="alert">
          {code.error}
        </p>
      )}
      <div className="dmx-dialog-actions">
        <span className="dmx-spacer" />
        <button type="button" className="dmx-button" onClick={onClose}>
          {result && !hasChanges ? t('code.close') : t('import.cancel')}
        </button>
        {!result && (
          <button
            type="button"
            className="dmx-button dmx-primary"
            disabled={update.busy || code.chosen.length === 0}
            onClick={() => void update.preview(code.chosen, code.choice)}
          >
            {t('code.showChanges')}
          </button>
        )}
        {hasChanges && (
          <button
            type="button"
            className="dmx-button dmx-primary"
            onClick={() => update.apply() && onClose()}
          >
            {t('code.apply')}
          </button>
        )}
      </div>
    </Dialog>
  );
}
