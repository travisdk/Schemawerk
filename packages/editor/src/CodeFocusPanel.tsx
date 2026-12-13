// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter, CodeOutline } from '@schemawerk/core';
import { CodeFocusRadio } from './CodeFocusChoice';
import { CodeMoreOptions } from './CodeMoreOptions';
import { t } from './messages';

/**
 * Klassediagrammets udvælgelse: datamodellen som det ene synlige valg, eller beskeden om at der ikke
 * er nogen, og resten under «Flere valg».
 */
export function CodeFocusPanel({
  outline,
  filter,
  onChange,
}: {
  readonly outline: CodeOutline;
  readonly filter: CodeFilter;
  onChange(filter: CodeFilter): void;
}) {
  const count = outline.types.filter((type) => type.selected).length;
  return (
    <div className="dmx-code-options">
      {outline.hasEfModel ? (
        <fieldset className="dmx-code-fieldset">
          <legend>{t('code.focus')}</legend>
          <CodeFocusRadio value="ef" filter={filter} focus={outline.focus} onChange={onChange} />
        </fieldset>
      ) : (
        outline.focus === 'domain' && <p className="dmx-dialog-text">{t('code.noEfModel')}</p>
      )}
      <p className="dmx-dialog-text" role="status" data-testid="code-count">
        {t('code.count', { count, total: outline.types.length })}
      </p>
      <CodeMoreOptions outline={outline} filter={filter} onChange={onChange} />
    </div>
  );
}
