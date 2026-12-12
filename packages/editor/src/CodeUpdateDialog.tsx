// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId } from 'react';
import type { CodeImportService, ExampleRegistry } from '@schemawerk/core';
import { CodeChangeList } from './CodeChangeList';
import { CodeExampleUpdate } from './CodeExampleUpdate';
import { CodeSourceButtons } from './CodeSourceButtons';
import { CodeUpdateActions } from './CodeUpdateActions';
import { CodeUpdateOptions } from './CodeUpdateOptions';
import { Dialog } from './Dialog';
import { t } from './messages';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';
import { useCodeUpdate } from './useCodeUpdate';
import { useUpdateChoices } from './useUpdateChoices';

interface Props {
  readonly store: EditorStore;
  readonly service: CodeImportService;
  readonly platform: PlatformServices;
  readonly examples: ExampleRegistry | undefined;
  onClose(): void;
}

/** Vælg koden, se hvad der er ændret, og opdatér diagrammet. */
export function CodeUpdateDialog({ store, service, platform, examples, onClose }: Props) {
  const titleId = useId();
  const target = store.getState().type.id === 'er' ? 'er' : 'class';
  const choices = useUpdateChoices(service, platform, store.getState().doc, target);
  const { code } = choices;
  const update = useCodeUpdate(store, service, code.setError);
  const { result } = update;
  const error = code.error ?? choices.outlineError;
  const pick = (mode: 'directory' | 'files') => {
    update.reset();
    return code.pick(mode);
  };
  return (
    <Dialog labelledBy={titleId} onClose={onClose}>
      <h2 id={titleId}>{t('code.updateTitle')}</h2>
      <p className="dmx-dialog-text">
        {t(target === 'er' ? 'code.updateIntro' : 'code.updateClassIntro')}
      </p>
      <CodeSourceButtons onPick={pick} />
      <CodeExampleUpdate
        doc={store.getState().doc}
        examples={examples}
        code={code}
        onPicked={update.reset}
      />
      {code.analysis && !result && (
        <CodeUpdateOptions
          service={service}
          target={target}
          code={code}
          outline={choices.outline}
          resetKey={choices.resetKey}
          onReset={choices.reset}
        />
      )}
      {result && <CodeChangeList result={result} />}
      {error && (
        <p className="dmx-dialog-text" role="alert">
          {error}
        </p>
      )}
      <CodeUpdateActions
        result={result}
        disabled={update.busy || code.chosen.length === 0 || Boolean(choices.outlineError)}
        onClose={onClose}
        onBack={update.reset}
        onPreview={() => void update.preview(code.chosen, code.choice)}
        onApply={() => update.apply() && onClose()}
      />
    </Dialog>
  );
}
