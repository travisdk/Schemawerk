// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useSyncExternalStore } from 'react';
import type { ThemeName } from '@schemawerk/core';
import { currentTheme } from './export-actions';
import { usePreferences } from './preferences';

const QUERY = '(prefers-color-scheme: dark)';

function subscribe(onChange: () => void): () => void {
  if (typeof matchMedia !== 'function') return () => {};
  const media = matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** Det tema der vises nu; følger både indstillingen og systemets tema. */
export function useThemeName(): ThemeName {
  const preference = usePreferences().theme;
  const system = useSyncExternalStore(subscribe, currentTheme);
  return preference === 'system' ? system : preference;
}
