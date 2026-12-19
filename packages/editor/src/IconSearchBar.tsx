// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ICON_CATEGORIES, type IconCategory } from '@schemawerk/icons';
import type { KeyboardEvent } from 'react';
import { t } from './messages';

/** Søgefelt og kategorivalg over ikongitteret. */
export function IconSearchBar({
  query,
  onQuery,
  category,
  onCategory,
  onSubmit,
}: {
  readonly query: string;
  onQuery(query: string): void;
  readonly category: IconCategory | 'all';
  onCategory(category: IconCategory | 'all'): void;
  /** Enter i søgefeltet: vælg det bedste match. */
  onSubmit(): void;
}) {
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onSubmit();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const dialog = e.currentTarget.closest('[role="dialog"]');
      dialog?.querySelector<HTMLButtonElement>('.dmx-icon-results .dmx-icon-button')?.focus();
    }
  };
  return (
    <div className="dmx-decor-toolbar">
      <input
        type="search"
        className="dmx-decor-search"
        placeholder={t('icons.search')}
        aria-label={t('icons.search')}
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <select
        aria-label={t('icons.category')}
        value={category}
        onChange={(e) => onCategory(e.target.value as IconCategory | 'all')}
      >
        <option value="all">{t('icons.allCategories')}</option>
        {ICON_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {t(`icons.cat.${c}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
