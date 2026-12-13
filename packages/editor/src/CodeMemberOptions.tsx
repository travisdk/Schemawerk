// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChoice } from './CodeImportOptions';
import { t } from './messages';

/** Hvilke medlemmer klasserne viser. */
export function CodeMemberOptions({
  choice,
  target,
  onChange,
}: {
  readonly choice: CodeChoice;
  readonly target: 'class' | 'er';
  onChange(choice: CodeChoice): void;
}) {
  return (
    <>
      <label>
        <input
          type="checkbox"
          checked={choice.includePrivate}
          onChange={(e) => onChange({ ...choice, includePrivate: e.target.checked })}
        />
        {t('code.includePrivate')}
      </label>
      {target === 'class' && (
        <label>
          <input
            type="checkbox"
            checked={choice.foldInherited}
            onChange={(e) => onChange({ ...choice, foldInherited: e.target.checked })}
          />
          {t('code.foldInherited')}
        </label>
      )}
      {target === 'class' && (
        <label>
          <input
            type="checkbox"
            checked={choice.hideBases}
            onChange={(e) => onChange({ ...choice, hideBases: e.target.checked })}
          />
          {t('code.hideBases')}
        </label>
      )}
    </>
  );
}
