// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';

/** Luk/annuller og importér. Når advarslerne vises, er der kun «Luk». */
export function CodeImportActions({
  done,
  disabled,
  onImport,
  onClose,
}: {
  readonly done: boolean;
  readonly disabled: boolean;
  onImport(): void;
  onClose(): void;
}) {
  return (
    <div className="dmx-dialog-actions">
      <span className="dmx-spacer" />
      <button type="button" className="dmx-button" onClick={onClose}>
        {done ? t('code.close') : t('import.cancel')}
      </button>
      {!done && (
        <button
          type="button"
          className="dmx-button dmx-primary"
          disabled={disabled}
          onClick={onImport}
        >
          {t('import.import')}
        </button>
      )}
    </div>
  );
}
