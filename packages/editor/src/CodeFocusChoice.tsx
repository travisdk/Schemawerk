// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter, CodeFocus } from '@schemawerk/core';
import { toggled } from './CodeFolderList';
import { CodeHintedRadio } from './CodeHintedRadio';
import { t } from './messages';

interface Props {
  readonly filter: CodeFilter;
  readonly focus: CodeFocus;
  onChange(filter: CodeFilter): void;
}

/** Ét fokusvalg. Et nyt fokus begynder forfra med træet; de tilvalgte grupper beholdes. */
export function CodeFocusRadio({ value, filter, focus, onChange }: Props & { value: CodeFocus }) {
  return (
    <CodeHintedRadio
      name="code-focus"
      label={t(`code.focus.${value}`)}
      hint={t(`code.focus.${value}.hint`)}
      checked={focus === value}
      onChange={() => onChange({ ...filter, focus: value, include: [], exclude: [] })}
    />
  );
}

/** Projekterne, når der vælges efter projekt. */
export function CodeProjectList({
  filter,
  projects,
  onChange,
}: Omit<Props, 'focus'> & { readonly projects: readonly string[] }) {
  const chosen = new Set(filter.projects ?? projects);
  return (
    <fieldset className="dmx-code-fieldset">
      <legend>{t('code.projects')}</legend>
      {projects.map((name) => (
        <label key={name}>
          <input
            type="checkbox"
            checked={chosen.has(name)}
            onChange={(e) =>
              onChange({ ...filter, projects: [...toggled(chosen, name, e.target.checked)] })
            }
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}
