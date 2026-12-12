// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { CodeEfSource } from './CodeEfSource';
import { CodeHelp } from './CodeHelp';
import { CodeHintedRadio } from './CodeHintedRadio';
import type { CodeChoice } from './CodeImportOptions';
import { t } from './messages';

/** Klassediagram (klasserne) eller ER-diagram (databasen), med hjælpen til valget. */
export function CodeTargetChoice({
  choice,
  canEr,
  hasModelSnapshot,
  onChange,
}: {
  readonly choice: CodeChoice;
  readonly canEr: boolean;
  readonly hasModelSnapshot: boolean;
  onChange(choice: CodeChoice): void;
}) {
  const er = canEr && choice.target === 'er';
  return (
    <fieldset className="dmx-code-fieldset">
      <legend>{t('code.diagram')}</legend>
      <CodeHintedRadio
        name="code-target"
        label={t('code.classDiagram')}
        hint={t('code.classDiagram.hint')}
        checked={!er}
        onChange={() => onChange({ ...choice, target: 'class' })}
      />
      <CodeHintedRadio
        name="code-target"
        label={t('code.erDiagram')}
        hint={t(canEr ? 'code.erDiagram.hint' : 'code.erDiagram.unavailable')}
        checked={er}
        disabled={!canEr}
        onChange={() => onChange({ ...choice, target: 'er' })}
      />
      {er && hasModelSnapshot && (
        <CodeEfSource
          value={choice.efSource}
          onChange={(efSource) => onChange({ ...choice, efSource })}
        />
      )}
      <CodeHelp />
    </fieldset>
  );
}
