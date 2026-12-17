// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { LEVEL_CHOICES, type LevelChoice } from '@schemawerk/core';
import { t } from './messages';
import { FieldGroup } from './PrintFields';

/** Valget mellem det åbne niveau og alle niveauer, i en radiogruppe. */
export function LevelFields({
  value,
  onChange,
}: {
  readonly value: LevelChoice;
  readonly onChange: (value: LevelChoice) => void;
}) {
  return (
    <FieldGroup legend={t('levels.exportLegend')}>
      {LEVEL_CHOICES.map((choice) => (
        <label key={choice} className="dmx-check">
          <input
            type="radio"
            name="dmx-levels"
            value={choice}
            checked={value === choice}
            onChange={() => onChange(choice)}
          />
          <span>{t(`levels.export.${choice}`)}</span>
        </label>
      ))}
    </FieldGroup>
  );
}
