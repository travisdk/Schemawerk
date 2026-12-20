// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState } from 'react';
import { lucideRef, tablerRef } from '@schemawerk/core';
import {
  searchCatalog,
  type CatalogEntry,
  type IconCategory,
  type IconSetId,
} from '@schemawerk/icons';
import { t } from './messages';
import { readRecentIcons, rememberIcon } from './recent-icons';
import { useIconCatalog } from './useIconCatalog';
import { IconGrid } from './IconGrid';
import { IconSearchBar } from './IconSearchBar';

/** Ikon-strengen for et søgeresultat (`lucide:navn` eller `tabler:navn`). */
const refOf = (entry: CatalogEntry): string =>
  entry.set === 'tabler' ? tablerRef(entry.name) : lucideRef(entry.name);

/** Visningen viser højst så mange ikoner ad gangen; søgningen indsnævrer resten. */
const SHOW_LIMIT = 240;

/** Søgning, kategorier, sæt, senest brugte og et gitter med ikoner. `onPick` får ikonets id. */
export function IconBrowser({
  disabled,
  onPick,
}: {
  readonly disabled: boolean;
  onPick(ref: string): unknown;
}) {
  const catalog = useIconCatalog();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<IconCategory | 'all'>('all');
  const [set, setSet] = useState<IconSetId | 'all'>('all');
  const [recent, setRecent] = useState<string[]>(() => readRecentIcons());
  const matches = useMemo(
    () => (catalog ? searchCatalog(catalog, query, category, set) : []),
    [catalog, query, category, set],
  );

  const apply = (ref: string) => {
    if (onPick(ref) === false) return;
    setRecent(rememberIcon(ref));
  };

  const shown = matches.slice(0, SHOW_LIMIT).map(refOf);
  const first = shown[0];
  return (
    <>
      <IconSearchBar
        query={query}
        onQuery={setQuery}
        category={category}
        onCategory={setCategory}
        set={set}
        onSet={setSet}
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
        {!catalog ? (
          <p className="dmx-dialog-text" role="status">
            {t('icons.loading')}
          </p>
        ) : shown.length === 0 ? (
          <p className="dmx-dialog-text">{t('icons.noResults')}</p>
        ) : (
          <IconGrid references={shown} disabled={disabled} onPick={apply} />
        )}
      </div>
      {catalog && matches.length > SHOW_LIMIT && (
        <p className="dmx-dialog-text">
          {t('icons.moreResults', { count: SHOW_LIMIT, total: matches.length })}
        </p>
      )}
    </>
  );
}
