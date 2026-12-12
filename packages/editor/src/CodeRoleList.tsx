// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter, CodeOutlineType, CodeRole } from '@schemawerk/core';
import { toggled } from './CodeFolderList';
import { t } from './messages';

/** Grupperne der er udeladt, med antal, så de kan tilvælges. */
export function CodeRoleList({
  types,
  filter,
  onChange,
}: {
  readonly types: readonly CodeOutlineType[];
  readonly filter: CodeFilter;
  onChange(filter: CodeFilter): void;
}) {
  const added = new Set(filter.roles ?? []);
  const counts = new Map<CodeRole, number>();
  for (const type of types) {
    const role = type.role ?? (type.selected ? null : 'other');
    if (role && (!type.selected || added.has(role))) counts.set(role, (counts.get(role) ?? 0) + 1);
  }
  if (counts.size === 0) return null;
  return (
    <fieldset className="dmx-code-fieldset" data-testid="code-roles">
      <legend>{t('code.excluded')}</legend>
      {[...counts].map(([role, count]) => (
        <label key={role}>
          <input
            type="checkbox"
            checked={added.has(role)}
            onChange={(e) =>
              onChange({ ...filter, roles: [...toggled(added, role, e.target.checked)] })
            }
          />
          {t(`code.role.${role}`)} ({count})
        </label>
      ))}
    </fieldset>
  );
}
