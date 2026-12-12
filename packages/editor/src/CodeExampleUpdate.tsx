// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ExampleRegistry } from '@schemawerk/core';
import { errorText } from './errors';
import { t } from './messages';
import type { useCodeFiles } from './useCodeFiles';

/**
 * For et diagram fra et kodeeksempel: brug eksemplets næste udgave af koden i stedet for en mappe.
 * Diagrammet husker eksemplet i `data.example`, som en opdatering lader stå.
 */
export function CodeExampleUpdate({
  doc,
  examples,
  code,
  onPicked,
}: {
  readonly doc: DiagramDocument;
  readonly examples: ExampleRegistry | undefined;
  readonly code: ReturnType<typeof useCodeFiles>;
  onPicked(): void;
}) {
  const id = doc.nodes.map((n) => n.data.example).find((v) => typeof v === 'string');
  const files = typeof id === 'string' ? examples?.get(id)?.updateFiles : undefined;
  if (!files) return null;
  const use = () => {
    onPicked();
    code.load(files, '').catch((e: unknown) => code.setError(errorText(e)));
  };
  return (
    <p className="dmx-dialog-text">
      {t('code.exampleHint')}{' '}
      <button type="button" className="dmx-button" onClick={use}>
        {t('code.exampleUse')}
      </button>
    </p>
  );
}
