// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';

/** Vælger om markørknapperne sætter markører på de markerede emner, eller fremhæver en markør. */
export function MarkerModeSwitch({
  highlighting,
  onMode,
}: {
  readonly highlighting: boolean;
  onMode(mode: 'set' | 'highlight'): void;
}) {
  return (
    <div className="dmx-segmented" role="group" aria-label={t('icons.tabMarkers')}>
      <button
        type="button"
        className="dmx-button"
        aria-pressed={!highlighting}
        onClick={() => onMode('set')}
      >
        {t('icons.modeSet')}
      </button>
      <button
        type="button"
        className="dmx-button"
        aria-pressed={highlighting}
        onClick={() => onMode('highlight')}
      >
        {t('icons.modeHighlight')}
      </button>
    </div>
  );
}
