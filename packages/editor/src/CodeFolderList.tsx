// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChoice } from './CodeImportOptions';
import { t } from './messages';

export function toggled<T>(set: ReadonlySet<T>, value: T, on: boolean): Set<T> {
  const next = new Set(set);
  if (on) next.add(value);
  else next.delete(value);
  return next;
}

/** Hvilke mapper og filer der skal med. */
export function CodeFolderList({
  choice,
  groupCounts,
  onChange,
}: {
  readonly choice: CodeChoice;
  readonly groupCounts: ReadonlyMap<string, number>;
  onChange(choice: CodeChoice): void;
}) {
  return (
    <fieldset className="dmx-code-fieldset">
      <legend>{t('code.folders')}</legend>
      {[...groupCounts].map(([name, count]) => (
        <label key={name}>
          <input
            type="checkbox"
            checked={choice.groups.has(name)}
            onChange={(e) =>
              onChange({ ...choice, groups: toggled(choice.groups, name, e.target.checked) })
            }
          />
          {name} ({count})
        </label>
      ))}
    </fieldset>
  );
}
