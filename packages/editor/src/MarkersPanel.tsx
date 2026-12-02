// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import { MARKER_CATEGORY_IDS, markerLabel, type MarkerCategory } from '@schemawerk/core';
import { MarkerModeSwitch } from './MarkerModeSwitch';
import { MarkerRow } from './MarkerRow';
import { runDecor } from './decor-actions';
import { useEditor, useEditorStore } from './context';
import { selectedIds } from './selection';
import { t } from './messages';

/** Markørfanen: sæt markører på de markerede emner, eller vælg en markør til fremhævning. */
export function MarkersPanel({ onApplied }: { readonly onApplied: () => void }) {
  const store = useEditorStore();
  const [mode, setMode] = useState<'set' | 'highlight'>('set');
  const highlight = useEditor((s) => s.highlightMarker);
  const hasTarget = useEditor((s) => selectedIds(s).length > 0);
  const highlighting = mode === 'highlight';

  const pick = (markerId: string) => {
    if (highlighting) {
      store.getState().setHighlightMarker(highlight === markerId ? null : markerId);
      return;
    }
    if (runDecor(store, { kind: 'marker', markerId })) onApplied();
  };
  const clearCategory = (category: MarkerCategory) => {
    if (runDecor(store, { kind: 'clearCategory', category })) onApplied();
  };

  return (
    <div className="dmx-decor-markers">
      {!hasTarget && !highlighting && <p className="dmx-dialog-text">{t('icons.noSelection')}</p>}
      <MarkerModeSwitch highlighting={highlighting} onMode={setMode} />
      {highlighting && (
        <p className="dmx-dialog-text">
          {highlight
            ? t('icons.highlighting', { marker: markerLabel(highlight) })
            : t('icons.highlightHint')}
        </p>
      )}
      {MARKER_CATEGORY_IDS.map((category) => (
        <MarkerRow
          key={category}
          category={category}
          highlighting={highlighting}
          highlight={highlight}
          hasTarget={hasTarget}
          onPick={pick}
          onClear={clearCategory}
        />
      ))}
      {highlight && (
        <button
          type="button"
          className="dmx-button"
          onClick={() => store.getState().setHighlightMarker(null)}
        >
          {t('icons.stopHighlight')}
        </button>
      )}
    </div>
  );
}
