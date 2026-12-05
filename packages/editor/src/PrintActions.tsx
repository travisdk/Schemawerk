// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';
import type { PrintIntent } from './PrintDialog';
import type { PrintCommands } from './usePrintCommands';

/** Knapperne nederst, og forklaringen når udskrift ikke kan lade sig gøre. */
export function PrintActions({
  intent,
  commands,
  onClose,
}: {
  readonly intent: PrintIntent;
  readonly commands: PrintCommands;
  readonly onClose: () => void;
}) {
  const style = (primary: boolean) => (primary ? 'dmx-button dmx-primary' : 'dmx-button');
  return (
    <>
      {commands.unavailable && (
        <div className="dmx-print-fallback" role="alert">
          <p>{t('print.unavailable')}</p>
          <button
            type="button"
            className="dmx-button dmx-primary"
            disabled={!commands.ready}
            onClick={() => void commands.saveAndOpen()}
          >
            {t('print.saveAndOpen')}
          </button>
        </div>
      )}
      <div className="dmx-dialog-actions">
        <span className="dmx-spacer" />
        <button type="button" className="dmx-button" onClick={onClose}>
          {t('print.close')}
        </button>
        <button
          type="button"
          className={style(intent === 'print')}
          aria-disabled={!commands.ready}
          onClick={() => void commands.print()}
        >
          {t('print.print')}
        </button>
        <button
          type="button"
          className={style(intent === 'pdf')}
          aria-disabled={!commands.ready}
          onClick={() => void commands.save()}
        >
          {t('print.savePdf')}
        </button>
      </div>
    </>
  );
}
