// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState } from 'react';
import { lucideRef } from '@schemawerk/core';
import { searchIcons, type IconCategory } from '@schemawerk/icons';
import { t } from './messages';
import { readRecentIcons, rememberIcon } from './recent-icons';
import { useLucideNames } from './useLucideNames';
import { IconGrid } from './IconGrid';
import { IconSearchBar } from './IconSearchBar';

/** Visningen viser højst så mange ikoner ad gangen; søgningen indsnævrer resten. */
const SHOW_LIMIT = 240;

/** Søgning, kategorier, senest brugte og et gitter med ikoner. `onPick` får ikonets id. */
export function IconBrowser({
  disabled,
  onPick,
}: {
  readonly disabled: boolean;
  onPick(ref: string): unknown;
}) {
  const names = useLucideNames();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<IconCategory | 'all'>('all');
  const [recent, setRecent] = useState<string[]>(() => readRecentIcons());
  const matches = useMemo(
    () => (names ? searchIcons(names, query, category) : []),
    [names, query, category],
  );

  const apply = (ref: string) => {
    if (onPick(ref) === false) return;
    setRecent(rememberIcon(ref));
  };

  const shown = matches.slice(0, SHOW_LIMIT).map((name) => lucideRef(name));
  const first = shown[0];
  return (
    <>
      <IconSearchBar
        query={query}
        onQuery={setQuery}
        category={category}
        onCategory={setCategory}
        onSubmit={() => {
          if (first && !disabled) apply(first);
        }}
      />
      {recent.length > 0 && (
        <div className="dmx-decor-recent" role="group" aria-label={t('icons.recent')}>
          <span className="dmx-decor-label">{t('icons.recent')}</span>
          <IconGrid references={recent} disabled={disabled} onPick={apply} />
        </div>
      )}
      <div className="dmx-icon-results">
        {!names ? (
          <p className="dmx-dialog-text" role="status">
            {t('icons.loading')}
          </p>
        ) : shown.length === 0 ? (
          <p className="dmx-dialog-text">{t('icons.noResults')}</p>
        ) : (
          <IconGrid references={shown} disabled={disabled} onPick={apply} />
        )}
      </div>
      {names && matches.length > SHOW_LIMIT && (
        <p className="dmx-dialog-text">
          {t('icons.moreResults', { count: SHOW_LIMIT, total: matches.length })}
        </p>
      )}
    </>
  );
}
