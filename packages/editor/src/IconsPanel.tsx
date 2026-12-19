// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEditor, useEditorStore } from './context';
import { selectedIds } from './selection';
import { t } from './messages';
import { runDecor } from './decor-actions';
import { IconBrowser } from './IconBrowser';

/** Ikonfanen i ikonvælgeren: et valg sætter ikonet på de markerede emner. */
export function IconsPanel({ onApplied }: { readonly onApplied: () => void }) {
  const store = useEditorStore();
  const hasTarget = useEditor((s) => selectedIds(s).length > 0);
  return (
    <div className="dmx-decor-icons">
      {!hasTarget && <p className="dmx-dialog-text">{t('icons.noSelection')}</p>}
      <IconBrowser
        disabled={!hasTarget}
        onPick={(ref) => {
          if (!runDecor(store, { kind: 'icons', refs: [ref] })) return false;
          onApplied();
          return true;
        }}
      />
      <button
        type="button"
        className="dmx-button"
        disabled={!hasTarget}
        onClick={() => {
          if (runDecor(store, { kind: 'clearIcons' })) onApplied();
        }}
      >
        {t('icons.removeIcons')}
      </button>
    </div>
  );
}
