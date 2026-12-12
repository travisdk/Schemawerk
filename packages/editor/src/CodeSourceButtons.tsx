// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';

/** Knapperne der vælger kildekoden: en mappe eller enkelte filer. */
export function CodeSourceButtons({
  onPick,
}: {
  onPick(mode: 'directory' | 'files'): Promise<void>;
}) {
  return (
    <div className="dmx-dialog-actions">
      <button type="button" className="dmx-button" onClick={() => void onPick('directory')}>
        {t('code.chooseFolder')}
      </button>
      <button type="button" className="dmx-button" onClick={() => void onPick('files')}>
        {t('code.chooseFiles')}
      </button>
    </div>
  );
}
