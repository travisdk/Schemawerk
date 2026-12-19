// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  CodeFilter,
  CodeImportAnalysis,
  CodeImportService,
  CodeLanguage,
} from '@schemawerk/core';
import { toggled } from './CodeFolderList';
import { CodeMemberOptions } from './CodeMemberOptions';
import { CodeTargetChoice } from './CodeTargetChoice';
import { t } from './messages';

/** Brugerens valg i kodeimport-dialogen. */
export interface CodeChoice {
  readonly groups: ReadonlySet<string>;
  readonly languages: ReadonlySet<CodeLanguage>;
  readonly includePrivate: boolean;
  /** Klassediagram: nedarvede medlemmer vises i de afledte klasser. */
  readonly foldInherited: boolean;
  /** Klassediagram: fælles basisklasser skjules, og de afledte klasser viser basisklassens navn. */
  readonly hideBases: boolean;
  /** Klassediagram: id-referencer uden navigation vises som association eller med «by id». */
  readonly idReferences: 'association' | 'by-id';
  /** Klassediagram: fremmednøgle-felter, der hører til en navigation, skjules. */
  readonly hideForeignKeys: boolean;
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
  /** Ved opdatering ligger diagramtypen fast. */
  readonly fixedTarget?: boolean;
  onChange(choice: CodeChoice): void;
}

export function CodeImportOptions(props: Props) {
  const { service, analysis, choice, canEr, fixedTarget = false, onChange } = props;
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
      {!fixedTarget && (
        <CodeTargetChoice
          choice={choice}
          canEr={canEr}
          hasModelSnapshot={analysis.hasModelSnapshot}
          onChange={onChange}
        />
      )}
    </div>
  );
}
