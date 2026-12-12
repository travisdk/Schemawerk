// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeUpdateResult } from '@schemawerk/core';
import { t } from './messages';

/** Annuller eller luk, ret valgene, vis ændringerne og anvend dem. */
export function CodeUpdateActions({
  result,
  disabled,
  onClose,
  onBack,
  onPreview,
  onApply,
}: {
  readonly result: CodeUpdateResult | null;
  readonly disabled: boolean;
  onClose(): void;
  onBack(): void;
  onPreview(): void;
  onApply(): void;
}) {
  const canApply = Boolean(result && (result.changes.length > 0 || result.choicesChanged));
  return (
    <div className="dmx-dialog-actions">
      {result && (
        <button type="button" className="dmx-button" onClick={onBack}>
          {t('code.backToChoices')}
        </button>
      )}
      <span className="dmx-spacer" />
      <button type="button" className="dmx-button" onClick={onClose}>
        {result && !canApply ? t('code.close') : t('import.cancel')}
      </button>
      {!result && (
        <button
          type="button"
          className="dmx-button dmx-primary"
          disabled={disabled}
          onClick={onPreview}
        >
          {t('code.showChanges')}
        </button>
      )}
      {canApply && (
        <button type="button" className="dmx-button dmx-primary" onClick={onApply}>
          {t('code.apply')}
        </button>
      )}
    </div>
  );
}
