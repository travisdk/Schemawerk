// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId } from 'react';
import { t } from './messages';
import { MINIMAP_MODES, type MinimapMode } from './minimap-visibility';
import type { Preferences } from './preferences';

const LABELS: Record<MinimapMode, string> = {
  auto: t('prefs.minimapAuto'),
  always: t('prefs.minimapAlways'),
  never: t('prefs.minimapNever'),
};

/** Valget i Indstillinger: minikortet automatisk, altid til eller altid fra. */
export function PrefsMinimapRow({
  prefs,
  setPrefs,
}: {
  readonly prefs: Preferences;
  readonly setPrefs: (next: Preferences) => void;
}) {
  const id = useId();
  return (
    <div className="dmx-prefs-row">
      <span id={id}>{t('prefs.minimap')}</span>
      <div className="dmx-prefs-control">
        <div className="dmx-segmented" role="radiogroup" aria-labelledby={id}>
          {MINIMAP_MODES.map((mode) => (
            <label key={mode} className="dmx-segment">
              <input
                type="radio"
                name="minimap"
                value={mode}
                checked={prefs.minimap === mode}
                onChange={() => setPrefs({ ...prefs, minimap: mode })}
              />
              <span>{LABELS[mode]}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
