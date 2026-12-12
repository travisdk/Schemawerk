// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange, CodeUpdateResult } from '@schemawerk/core';
import { t } from './messages';

function Changes({
  changes,
  testId,
}: {
  readonly changes: readonly CodeChange[];
  readonly testId: string;
}) {
  return (
    <ul className="dmx-code-list" data-testid={testId}>
      {changes.map((c, i) => (
        <li key={i}>
          {t(`code.change.${c.kind}`)} {t(`code.element.${c.element}`)} <strong>{c.name}</strong>
          {c.detail ? ` (${c.detail})` : ''}
        </li>
      ))}
    </ul>
  );
}

/** Det koden har ændret, og for sig det nye valg giver, og advarslerne fra læsningen. */
export function CodeChangeList({ result }: { readonly result: CodeUpdateResult }) {
  const { changes, warnings, choicesChanged } = result;
  const fromChoices = changes.filter((c) => c.cause === 'choices');
  const fromCode = changes.filter((c) => c.cause !== 'choices');
  const intro = () => {
    if (changes.length === 0) return t(choicesChanged ? 'code.choicesOnly' : 'code.noChanges');
    return t(choicesChanged ? 'code.changesIntroChoices' : 'code.changesIntro', {
      count: changes.length,
    });
  };
  return (
    <>
      <p className="dmx-dialog-text">{intro()}</p>
      {choicesChanged && fromCode.length > 0 && <h3>{t('code.changesCode')}</h3>}
      {fromCode.length > 0 && <Changes changes={fromCode} testId="code-changes" />}
      {fromChoices.length > 0 && (
        <>
          <h3>{t('code.changesChoices')}</h3>
          <Changes changes={fromChoices} testId="code-choice-changes" />
        </>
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
