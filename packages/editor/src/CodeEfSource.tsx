// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';

interface Props {
  readonly value: 'context' | 'snapshot';
  onChange(value: 'context' | 'snapshot'): void;
}

/** Valget mellem DbContext og ModelSnapshot, når filerne indeholder begge. */
export function CodeEfSource({ value, onChange }: Props) {
  return (
    <div className="dmx-code-ef-source" role="radiogroup" aria-label={t('code.efSource')}>
      <p className="dmx-dialog-text">{t('code.efSourceHint')}</p>
      <label>
        <input
          type="radio"
          name="code-ef-source"
          checked={value === 'context'}
          onChange={() => onChange('context')}
        />
        {t('code.efContext')}
      </label>
      <label>
        <input
          type="radio"
          name="code-ef-source"
          checked={value === 'snapshot'}
          onChange={() => onChange('snapshot')}
        />
        {t('code.efSnapshot')}
      </label>
    </div>
  );
}
