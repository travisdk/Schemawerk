// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';
import type { Preferences } from './preferences';

/** Valget i Indstillinger: tips nederst på lærredet. */
export function PrefsCanvasRow({
  prefs,
  setPrefs,
}: {
  readonly prefs: Preferences;
  readonly setPrefs: (next: Preferences) => void;
}) {
  return (
    <div className="dmx-prefs-row">
      <span>{t('prefs.canvas')}</span>
      <div className="dmx-prefs-control">
        <label className="dmx-check">
          <input
            type="checkbox"
            checked={prefs.showHints}
            onChange={(e) => setPrefs({ ...prefs, showHints: e.target.checked })}
          />
          {t('prefs.showHints')}
        </label>
      </div>
    </div>
  );
}
