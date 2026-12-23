// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, useState } from 'react';
import type { PanelField } from '@schemawerk/core';
import { Dialog } from '../Dialog';
import { IconBrowser } from '../IconBrowser';
import { IconGlyph } from '../IconGlyph';
import { t } from '../messages';
import { useWrite } from './useFieldWriter';

type IconFieldOf = Extract<PanelField, { kind: 'icon' }>;

/** Ikonet med knapper til at vælge (i ikonvælgeren) og fjerne det. */
export function PanelIconField({ field }: { readonly field: IconFieldOf }) {
  const [picking, setPicking] = useState(false);
  const titleId = useId();
  const write = useWrite();
  const set = (ref: string | null) => {
    write((doc) => field.write(doc, ref));
    setPicking(false);
  };
  return (
    <div className="dmx-panel-row" role="group" aria-label={field.label}>
      <span>{field.label}</span>
      <span className="dmx-panel-icon">
        {field.value && <IconGlyph icon={field.value} size={18} />}
        <button type="button" className="dmx-panel-button" onClick={() => setPicking(true)}>
          {t('panel.pickIcon')}
        </button>
        {field.value !== null && (
          <button
            type="button"
            className="dmx-panel-button"
            aria-label={t('icons.removeIcon')}
            title={t('icons.removeIcon')}
            onClick={() => set(null)}
          >
            ×
          </button>
        )}
      </span>
      {picking && (
        <Dialog labelledBy={titleId} className="dmx-icon-picker" onClose={() => setPicking(false)}>
          <h2 id={titleId}>{t('icons.pickTitle')}</h2>
          <div className="dmx-decor-icons">
            <IconBrowser disabled={false} onPick={set} />
          </div>
        </Dialog>
      )}
    </div>
  );
}
