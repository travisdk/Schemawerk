// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChoice } from './CodeImportOptions';
import { t } from './messages';

/** Hvordan id-referencer uden navigation vises i klassediagrammet. */
function IdReferenceSelect({
  choice,
  onChange,
}: {
  readonly choice: CodeChoice;
  onChange(choice: CodeChoice): void;
}) {
  return (
    <label>
      {t('code.idReferences')}{' '}
      <select
        value={choice.idReferences}
        onChange={(e) =>
          onChange({ ...choice, idReferences: e.target.value as CodeChoice['idReferences'] })
        }
      >
        <option value="association">{t('code.idReferences.association')}</option>
        <option value="by-id">{t('code.idReferences.byId')}</option>
      </select>
    </label>
  );
}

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
      {target === 'class' && <IdReferenceSelect choice={choice} onChange={onChange} />}
      {target === 'class' && (
        <label>
          <input
            type="checkbox"
            checked={choice.hideForeignKeys}
            onChange={(e) => onChange({ ...choice, hideForeignKeys: e.target.checked })}
          />
          {t('code.hideForeignKeys')}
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
