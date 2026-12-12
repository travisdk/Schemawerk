// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange } from '@schemawerk/core';
import { t } from './messages';

/** Ændringerne fra koden, én pr. linje, og advarslerne fra læsningen. */
export function CodeChangeList({
  changes,
  warnings,
}: {
  readonly changes: readonly CodeChange[];
  readonly warnings: readonly string[];
}) {
  return (
    <>
      <p className="dmx-dialog-text">
        {changes.length === 0
          ? t('code.noChanges')
          : t('code.changesIntro', { count: changes.length })}
      </p>
      {changes.length > 0 && (
        <ul className="dmx-code-list" data-testid="code-changes">
          {changes.map((c, i) => (
            <li key={i}>
              {t(`code.change.${c.kind}`)} {t(`code.element.${c.element}`)}{' '}
              <strong>{c.name}</strong>
              {c.detail ? ` (${c.detail})` : ''}
            </li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="dmx-code-list" data-testid="code-warnings">
          {warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
    </>
  );
}
