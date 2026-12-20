// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ICON_CATEGORIES, ICON_SETS, type IconCategory, type IconSetId } from '@schemawerk/icons';
import type { KeyboardEvent } from 'react';
import { t } from './messages';

type Filter<T extends string> = T | 'all';

/** Søgefelt og to filtre (sæt og kategori) over ikongitteret. */
export function IconSearchBar({
  query,
  onQuery,
  category,
  onCategory,
  set,
  onSet,
  onSubmit,
}: {
  readonly query: string;
  onQuery(query: string): void;
  readonly category: Filter<IconCategory>;
  onCategory(category: Filter<IconCategory>): void;
  readonly set: Filter<IconSetId>;
  onSet(set: Filter<IconSetId>): void;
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
      <Choice
        label={t('icons.set')}
        value={set}
        onChange={onSet}
        options={[
          ['all', t('icons.allSets')],
          ...ICON_SETS.map((s): [IconSetId, string] => [s.id as IconSetId, s.name]),
        ]}
      />
      <Choice
        label={t('icons.category')}
        value={category}
        onChange={onCategory}
        options={[
          ['all', t('icons.allCategories')],
          ...ICON_CATEGORIES.map((c): [IconCategory, string] => [c, t(`icons.cat.${c}`)]),
        ]}
      />
    </div>
  );
}

/** Et valg med navngivne muligheder, fx sæt eller kategori. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: T | 'all';
  readonly options: readonly (readonly [T | 'all', string])[];
  onChange(value: T | 'all'): void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T | 'all')}
    >
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}
