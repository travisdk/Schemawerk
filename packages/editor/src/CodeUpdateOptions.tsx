// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeImportService, CodeOutline } from '@schemawerk/core';
import { CodeEfSource } from './CodeEfSource';
import { CodeFocusPanel } from './CodeFocusPanel';
import { CodeFolderList } from './CodeFolderList';
import { CodeHelp } from './CodeHelp';
import { CodeImportOptions } from './CodeImportOptions';
import { t } from './messages';
import type { useCodeFiles } from './useCodeFiles';

interface Props {
  readonly service: CodeImportService;
  readonly code: ReturnType<typeof useCodeFiles>;
  readonly outline: CodeOutline | null;
  /** Skifter, når valgene nulstilles, så felter med egen tilstand bygges forfra. */
  readonly resetKey: number;
  onReset(): void;
}

/** Klassediagrammet: de samme valg som ved importen, udfyldt med dem diagrammet husker. */
function ClassOptions({ service, code, outline, resetKey, onReset }: Props) {
  const { analysis, choice, setChoice } = code;
  if (!analysis) return null;
  return (
    <>
      <button type="button" className="dmx-button dmx-code-reset" onClick={onReset}>
        {t('code.resetChoices')}
      </button>
      <div key={resetKey}>
        <CodeImportOptions
          service={service}
          analysis={analysis}
          choice={choice}
          canEr={false}
          fixedTarget
          onChange={setChoice}
        />
        <CodeHelp />
        {outline && (
          <CodeFocusPanel
            outline={outline}
            filter={choice.filter}
            hasDbContext={analysis.hasDbContext}
            onChange={(filter) => setChoice({ ...choice, filter })}
          />
        )}
      </div>
    </>
  );
}

/** ER: mapperne der skal læses, og kilden til EF Core-modellen. Klasser: importens valg. */
export function CodeUpdateOptions(props: Props & { readonly target: 'class' | 'er' }) {
  const { analysis, choice, setChoice, groupCounts } = props.code;
  if (props.target === 'class') return <ClassOptions {...props} />;
  return (
    <div className="dmx-code-options">
      <CodeFolderList choice={choice} groupCounts={groupCounts} onChange={setChoice} />
      {analysis?.hasModelSnapshot && (
        <CodeEfSource
          value={choice.efSource}
          onChange={(efSource) => setChoice({ ...choice, efSource })}
        />
      )}
    </div>
  );
}
