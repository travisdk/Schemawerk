// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, useState } from 'react';
import type { LevelChoice } from '@schemawerk/core';
import { Dialog } from './Dialog';
import { exportDocument } from './export-actions';
import { LevelFields } from './LevelFields';
import { t } from './messages';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';

/** Eksport af SVG eller PNG for et diagram i niveauer: det åbne niveau, eller alle niveauer. */
export function ExportLevelsDialog({
  kind,
  store,
  platform,
  onClose,
}: {
  readonly kind: 'svg' | 'png';
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  onClose(): void;
}) {
  const [levels, setLevels] = useState<LevelChoice>('open');
  const titleId = useId();
  const run = () => {
    onClose();
    void exportDocument(store, platform, kind, levels);
  };
  return (
    <Dialog labelledBy={titleId} onClose={onClose}>
      <h2 id={titleId}>{t('levels.exportTitle')}</h2>
      <LevelFields value={levels} onChange={setLevels} />
      <div className="dmx-dialog-actions">
        <button type="button" className="dmx-button" onClick={onClose}>
          {t('levels.export.cancel')}
        </button>
        <button type="button" className="dmx-button dmx-primary" onClick={run}>
          {t('levels.export.confirm')}
        </button>
      </div>
    </Dialog>
  );
}
