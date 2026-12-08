// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeImportAnalysis, CodeImportService, CodeLanguage } from '@schemawerk/core';
import { CodeEfSource } from './CodeEfSource';
import { t } from './messages';

/** Brugerens valg i kodeimport-dialogen. */
export interface CodeChoice {
  readonly groups: ReadonlySet<string>;
  readonly languages: ReadonlySet<CodeLanguage>;
  readonly includePrivate: boolean;
  readonly target: 'class' | 'er';
  /** ER-diagram: DbContext og entitetsklasser, eller ModelSnapshot fra migrationerne. */
  readonly efSource: 'context' | 'snapshot';
}

interface Props {
  readonly service: CodeImportService;
  readonly analysis: CodeImportAnalysis;
  readonly choice: CodeChoice;
  readonly groupCounts: ReadonlyMap<string, number>;
  /** ER-diagram kan vælges (der er en DbContext, og C# er valgt). */
  readonly canEr: boolean;
  onChange(choice: CodeChoice): void;
}

function toggled<T>(set: ReadonlySet<T>, value: T, on: boolean): Set<T> {
  const next = new Set(set);
  if (on) next.add(value);
  else next.delete(value);
  return next;
}

// Over 60 linjer bevidst: ren formular-markup uden logik; en opdeling i mikrokomponenter ville være kunstig.
export function CodeImportOptions({
  service,
  analysis,
  choice,
  groupCounts,
  canEr,
  onChange,
}: Props) {
  return (
    <div className="dmx-code-options">
      <p className="dmx-dialog-text" data-testid="code-summary">
        {t('code.found', { csharp: analysis.files.csharp, typescript: analysis.files.typescript })}
      </p>
      <fieldset className="dmx-code-fieldset">
        <legend>{t('code.languages')}</legend>
        {service.languages.map((l) => (
          <label key={l.id}>
            <input
              type="checkbox"
              checked={choice.languages.has(l.id)}
              disabled={analysis.files[l.id] === 0}
              onChange={(e) =>
                onChange({
                  ...choice,
                  languages: toggled(choice.languages, l.id, e.target.checked),
                })
              }
            />
            {l.label} ({analysis.files[l.id]})
          </label>
        ))}
      </fieldset>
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
      <label>
        <input
          type="checkbox"
          checked={choice.includePrivate}
          onChange={(e) => onChange({ ...choice, includePrivate: e.target.checked })}
        />
        {t('code.includePrivate')}
      </label>
      <fieldset className="dmx-code-fieldset">
        <legend>{t('code.diagram')}</legend>
        <label>
          <input
            type="radio"
            name="code-target"
            checked={!canEr || choice.target === 'class'}
            onChange={() => onChange({ ...choice, target: 'class' })}
          />
          {t('code.classDiagram')}
        </label>
        <label>
          <input
            type="radio"
            name="code-target"
            disabled={!canEr}
            checked={canEr && choice.target === 'er'}
            onChange={() => onChange({ ...choice, target: 'er' })}
          />
          {t('code.erDiagram')}
        </label>
        {canEr && choice.target === 'er' && analysis.hasModelSnapshot && (
          <CodeEfSource
            value={choice.efSource}
            onChange={(efSource) => onChange({ ...choice, efSource })}
          />
        )}
      </fieldset>
    </div>
  );
}
