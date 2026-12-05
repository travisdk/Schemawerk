// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId } from 'react';
import type { TextImport } from '@schemawerk/core';
import { t } from './messages';
import { Dialog } from './Dialog';

interface Props {
  readonly candidates: readonly TextImport[];
  onChoose(importer: TextImport): void;
  onClose(): void;
}

/** Vælger format når en tekstfil kan læses af flere formater, og teksten ikke afgør det. */
export function ImportChoiceDialog({ candidates, onChoose, onClose }: Props) {
  const titleId = useId();
  return (
    <Dialog labelledBy={titleId} onClose={onClose}>
      <h2 id={titleId}>{t('import.chooseFormat')}</h2>
      <p className="dmx-dialog-text">{t('import.chooseIntro')}</p>
      <div className="dmx-dialog-actions dmx-dialog-stack">
        {candidates.map((importer) => (
          <button
            key={importer.id}
            type="button"
            className="dmx-button"
            onClick={() => onChoose(importer)}
          >
            {importer.label}
          </button>
        ))}
      </div>
      <div className="dmx-dialog-actions">
        <span className="dmx-spacer" />
        <button type="button" className="dmx-button" onClick={onClose}>
          {t('import.cancel')}
        </button>
      </div>
    </Dialog>
  );
}
