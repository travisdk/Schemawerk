// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState } from 'react';
import { lucideRef } from '@schemawerk/core';
import { useEditor, useEditorStore } from './context';
import { selectedIds } from './selection';
import { t } from './messages';
import { runDecor } from './decor-actions';
import type { IconCategory } from './icon-categories';
import { readRecentIcons, rememberIcon } from './recent-icons';
import { searchIcons } from './icon-search';
import { useLucideNames } from './useLucideNames';
import { IconGrid } from './IconGrid';
import { IconSearchBar } from './IconSearchBar';

/** Visningen viser højst så mange ikoner ad gangen; søgningen indsnævrer resten. */
const SHOW_LIMIT = 240;

/** Ikonfanen: søgning, senest brugte, kategorier og et gitter. Et valg sætter ikonet på de markerede emner. */
export function IconsPanel({ onApplied }: { readonly onApplied: () => void }) {
  const store = useEditorStore();
  const hasTarget = useEditor((s) => selectedIds(s).length > 0);
  const names = useLucideNames();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<IconCategory | 'all'>('all');
  const [recent, setRecent] = useState<string[]>(() => readRecentIcons());
  const matches = useMemo(
    () => (names ? searchIcons(names, query, category) : []),
    [names, query, category],
  );

  const apply = (ref: string) => {
    if (!runDecor(store, { kind: 'icons', refs: [ref] })) return;
    setRecent(rememberIcon(ref));
    onApplied();
  };

  const shown = matches.slice(0, SHOW_LIMIT).map((name) => lucideRef(name));
  return (
    <div className="dmx-decor-icons">
      {!hasTarget && <p className="dmx-dialog-text">{t('icons.noSelection')}</p>}
      <IconSearchBar
        query={query}
        onQuery={setQuery}
        category={category}
        onCategory={setCategory}
      />
      {recent.length > 0 && (
        <div className="dmx-decor-recent" role="group" aria-label={t('icons.recent')}>
          <span className="dmx-decor-label">{t('icons.recent')}</span>
          <IconGrid references={recent} disabled={!hasTarget} onPick={apply} />
        </div>
      )}
      {!names ? (
        <p className="dmx-dialog-text" role="status">
          {t('icons.loading')}
        </p>
      ) : shown.length === 0 ? (
        <p className="dmx-dialog-text">{t('icons.noResults')}</p>
      ) : (
        <IconGrid references={shown} disabled={!hasTarget} onPick={apply} />
      )}
      {names && matches.length > SHOW_LIMIT && (
        <p className="dmx-dialog-text">
          {t('icons.moreResults', { count: SHOW_LIMIT, total: matches.length })}
        </p>
      )}
      <button
        type="button"
        className="dmx-button"
        disabled={!hasTarget}
        onClick={() => {
          if (runDecor(store, { kind: 'clearIcons' })) onApplied();
        }}
      >
        {t('icons.removeIcons')}
      </button>
    </div>
  );
}
