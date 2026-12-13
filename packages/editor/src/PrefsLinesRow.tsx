// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId } from 'react';
import { AUTO_ORTHOGONAL_LIMIT } from '@schemawerk/core';
import { t } from './messages';
import { LINE_PREFERENCES, type LinePreference } from './line-preference';
import type { Preferences } from './preferences';

const LABELS: Record<LinePreference, string> = {
  auto: t('prefs.linesAuto'),
  orthogonal: t('prefs.linesOrthogonal'),
  straight: t('prefs.linesStraight'),
};

/** Valget i Indstillinger: linjeføring i nye og importerede diagrammer. */
export function PrefsLinesRow({
  prefs,
  setPrefs,
}: {
  readonly prefs: Preferences;
  readonly setPrefs: (next: Preferences) => void;
}) {
  const id = useId();
  const hint = useId();
  return (
    <div className="dmx-prefs-row">
      <span id={id}>{t('prefs.lines')}</span>
      <div className="dmx-prefs-control">
        <div
          className="dmx-segmented"
          role="radiogroup"
          aria-labelledby={id}
          aria-describedby={hint}
        >
          {LINE_PREFERENCES.map((lines) => (
            <label key={lines} className="dmx-segment">
              <input
                type="radio"
                name="lines"
                value={lines}
                checked={prefs.lines === lines}
                onChange={() => setPrefs({ ...prefs, lines })}
              />
              <span>{LABELS[lines]}</span>
            </label>
          ))}
        </div>
        <p id={hint} className="dmx-prefs-note">
          {t('prefs.linesHint', { limit: AUTO_ORTHOGONAL_LIMIT })}
        </p>
      </div>
    </div>
  );
}
