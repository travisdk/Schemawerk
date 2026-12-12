// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter, CodeFocus } from '@schemawerk/core';
import { toggled } from './CodeFolderList';
import { CodeHintedRadio } from './CodeHintedRadio';
import { t } from './messages';

const FOCUS: readonly CodeFocus[] = ['domain', 'ef', 'projects', 'all'];

interface Props {
  readonly filter: CodeFilter;
  readonly projects: readonly string[];
  readonly hasDbContext: boolean;
  onChange(filter: CodeFilter): void;
}

function ProjectList({ filter, projects, onChange }: Omit<Props, 'hasDbContext'>) {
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

/** Valget af fokus, og projekterne når der vælges efter projekt. */
export function CodeFocusChoice(props: Props) {
  const { filter, hasDbContext, onChange } = props;
  const focus = filter.focus ?? 'domain';
  return (
    <>
      <fieldset className="dmx-code-fieldset">
        <legend>{t('code.focus')}</legend>
        {FOCUS.map((value) => (
          <CodeHintedRadio
            key={value}
            name="code-focus"
            label={t(`code.focus.${value}`)}
            hint={t(
              value === 'ef' && !hasDbContext
                ? 'code.focus.efUnavailable'
                : `code.focus.${value}.hint`,
            )}
            checked={focus === value}
            disabled={value === 'ef' && !hasDbContext}
            // Nyt fokus begynder forfra med træet; de tilvalgte grupper beholdes.
            onChange={() => onChange({ ...filter, focus: value, include: [], exclude: [] })}
          />
        ))}
      </fieldset>
      {focus === 'projects' && <ProjectList {...props} />}
    </>
  );
}
