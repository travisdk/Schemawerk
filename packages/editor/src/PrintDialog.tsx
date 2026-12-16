// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useState, type KeyboardEvent } from 'react';
import type { PageSetup, PdfService } from '@schemawerk/core';
import { Dialog } from './Dialog';
import { t } from './messages';
import { loadPageSetup, storePageSetup } from './page-setup-store';
import type { PlatformServices } from './platform';
import { isMac } from './platform-keys';
import { PrintActions } from './PrintActions';
import { PrintContentForm } from './PrintContentForm';
import { PrintPaperForm } from './PrintPaperForm';
import { PrintPreview } from './PrintPreview';
import { selectedIds, type EditorStore } from './store';
import { usePreparedPrint } from './usePreparedPrint';
import { usePrintCommands } from './usePrintCommands';

/** Hvorfor dialogen blev åbnet; bestemmer hvilken knap der er den primære. */
export type PrintIntent = 'pdf' | 'print';

export interface PrintDialogProps {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly service: PdfService;
  readonly intent: PrintIntent;
  readonly onClose: () => void;
}

/** Opsætningen i dialogen; hver ændring huskes til næste gang. */
function usePageSetup(hasSelection: boolean) {
  const [setup, setSetup] = useState(loadPageSetup);
  const change = (patch: Partial<PageSetup>) => {
    const next = { ...setup, ...patch };
    setSetup(next);
    storePageSetup(next);
  };
  // Uden markering bruges hele diagrammet, men det huskede valg bevares.
  const effective = useMemo(
    () => ({ ...setup, selectionOnly: setup.selectionOnly && hasSelection }),
    [setup, hasSelection],
  );
  return { setup, effective, change };
}

/** Fælles dialog for PDF og udskrift med forhåndsvisning. */
export function PrintDialog({ store, platform, service, intent, onClose }: PrintDialogProps) {
  const [hasSelection] = useState(() => selectedIds(store.getState()).length > 0);
  const { setup, effective, change } = usePageSetup(hasSelection);
  const state = usePreparedPrint(store, service, effective);
  const commands = usePrintCommands(store, platform, state, onClose);
  // Ctrl/Cmd+P i dialogen udskriver siderne i stedet for appens skærmbillede.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== 'p' || !(isMac ? e.metaKey : e.ctrlKey)) return;
    e.preventDefault();
    void commands.print();
  };
  return (
    <Dialog
      labelledBy="dmx-print-title"
      className="dmx-print-dialog"
      onClose={onClose}
      onKeyDown={onKeyDown}
    >
      <h2 id="dmx-print-title">{t('print.title')}</h2>
      <div className="dmx-print-body">
        <div className="dmx-print-settings">
          <PrintPaperForm setup={setup} onChange={change} />
          <PrintContentForm
            setup={setup}
            onChange={change}
            hasSelection={hasSelection}
            levelled={store.getState().type.levels !== undefined}
          />
        </div>
        <PrintPreview state={state} />
      </div>
      <PrintActions intent={intent} commands={commands} onClose={onClose} />
    </Dialog>
  );
}
