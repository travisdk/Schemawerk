// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  setPreferences,
  setLanguagePreference,
  getLanguagePreference,
  type Preferences,
} from './preferences';
import { t } from './messages';
import { isDirty, type EditorStore } from './store';

/**
 * Gemmer indstillingerne. Skifter sproget, genindlæses siden når der ikke er ugemte ændringer;
 * ellers får brugeren besked om at sproget skifter ved næste start.
 */
export function savePreferences(
  store: EditorStore,
  next: Preferences,
  language: string,
  closePrefs: () => void,
  refocus: () => void,
): void {
  setPreferences(next);
  closePrefs();
  if (language !== getLanguagePreference()) {
    setLanguagePreference(language);
    // Tekster som diagramtypernes navne beregnes ved opstart, så sproget skifter ved
    // genindlæsning. Med ugemte ændringer venter det til næste start.
    const current = store.getState();
    if (current.welcome || !isDirty(current)) {
      window.location.reload();
      return;
    }
    current.notify('info', t('notice.languageOnRestart'));
  }
  refocus();
}
