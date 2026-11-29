// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useId, useRef, useState } from 'react';
import { resolveLocale, systemLocale } from '@schemawerk/core';
import { t } from './messages';
import {
  LANGUAGES,
  getLanguagePreference,
  getPreferences,
  type Preferences,
  type ThemePreference,
} from './preferences';

export interface PreferencesDialogProps {
  /** Gem: `language` er et sprog-id eller "system". */
  onSave(preferences: Preferences, language: string): void;
  onClose(): void;
}

const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark'];

/** Indstillinger: sprog, tema og tips på lærredet. */
export function PreferencesDialog({ onSave, onClose }: PreferencesDialogProps) {
  const titleId = useId();
  const languageId = useId();
  const themeId = useId();
  const first = useRef<HTMLSelectElement>(null);
  const initialLanguage = getLanguagePreference();
  const [language, setLanguage] = useState(initialLanguage);
  const [prefs, setPrefs] = useState<Preferences>(getPreferences);

  useEffect(() => {
    first.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const systemId = resolveLocale(
    systemLocale(),
    LANGUAGES.map((l) => l.id),
  );
  const systemLabel = LANGUAGES.find((l) => l.id === systemId)?.label ?? systemId;
  const themeLabel = (theme: ThemePreference) =>
    theme === 'system'
      ? t('prefs.themeSystem')
      : theme === 'light'
        ? t('prefs.themeLight')
        : t('prefs.themeDark');

  return (
    <div className="dmx-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="dmx-dialog dmx-prefs"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={(e) => {
          e.preventDefault();
          onSave(prefs, language);
        }}
      >
        <h2 id={titleId}>{t('prefs.title')}</h2>

        <div className="dmx-prefs-row">
          <label htmlFor={languageId}>{t('prefs.language')}</label>
          <div className="dmx-prefs-control">
            <select
              ref={first}
              id={languageId}
              className="dmx-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option value="system">{t('prefs.languageSystem', { language: systemLabel })}</option>
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id} lang={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            {language !== initialLanguage && (
              <p className="dmx-prefs-note">{t('prefs.languageNote')}</p>
            )}
          </div>
        </div>

        <div className="dmx-prefs-row">
          <span id={themeId}>{t('prefs.theme')}</span>
          <div className="dmx-prefs-control">
            <div className="dmx-segmented" role="radiogroup" aria-labelledby={themeId}>
              {THEMES.map((theme) => (
                <label key={theme} className="dmx-segment">
                  <input
                    type="radio"
                    name="theme"
                    value={theme}
                    checked={prefs.theme === theme}
                    onChange={() => setPrefs({ ...prefs, theme })}
                  />
                  <span>{themeLabel(theme)}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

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

        <div className="dmx-dialog-actions">
          <span className="dmx-spacer" />
          <button type="button" className="dmx-button" onClick={onClose}>
            {t('prefs.cancel')}
          </button>
          <button type="submit" className="dmx-button dmx-primary">
            {t('prefs.save')}
          </button>
        </div>
      </form>
    </div>
  );
}
