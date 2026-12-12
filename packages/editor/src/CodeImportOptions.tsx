// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  CodeFilter,
  CodeImportAnalysis,
  CodeImportService,
  CodeLanguage,
} from '@schemawerk/core';
import { CodeEfSource } from './CodeEfSource';
import { toggled } from './CodeFolderList';
import { CodeMemberOptions } from './CodeMemberOptions';
import { t } from './messages';

/** Brugerens valg i kodeimport-dialogen. */
export interface CodeChoice {
  readonly groups: ReadonlySet<string>;
  readonly languages: ReadonlySet<CodeLanguage>;
  readonly includePrivate: boolean;
  /** Klassediagram: nedarvede medlemmer vises i de afledte klasser. */
  readonly foldInherited: boolean;
  readonly target: 'class' | 'er';
  /** ER-diagram: DbContext og entitetsklasser, eller ModelSnapshot fra migrationerne. */
  readonly efSource: 'context' | 'snapshot';
  /** Klassediagrammets udvælgelse. */
  readonly filter: CodeFilter;
}

interface Props {
  readonly service: CodeImportService;
  readonly analysis: CodeImportAnalysis;
  readonly choice: CodeChoice;
  /** ER-diagram kan vælges (der er en DbContext, og C# er valgt). */
  readonly canEr: boolean;
  onChange(choice: CodeChoice): void;
}

// Over 60 linjer bevidst: ren formular-markup uden logik; en opdeling i mikrokomponenter ville være kunstig.
export function CodeImportOptions({ service, analysis, choice, canEr, onChange }: Props) {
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
      <CodeMemberOptions
        choice={choice}
        target={canEr ? choice.target : 'class'}
        onChange={onChange}
      />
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
