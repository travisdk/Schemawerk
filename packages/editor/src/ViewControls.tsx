// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { RefObject } from 'react';
import type { CanvasHandle } from './Canvas';
import { useEditor, useEditorStore } from './context';
import { Icon } from './icons';
import { t } from './messages';
import { toggleMinimap } from './minimap-actions';

/** Alt+M: samme tast som viser i genvejslinjen. */
const MINIMAP_KEY = 'Alt+M';

/** Zoom ind og ud, og tilpas til skærm (nederst til højre på lærredet). */
export function ViewControls({
  canvas,
  refocus,
}: {
  canvas: RefObject<CanvasHandle | null>;
  refocus: () => void;
}) {
  const store = useEditorStore();
  const minimapShown = useEditor((s) => s.minimapShown);
  return (
    <div className="dmx-view-controls" role="group" aria-label={t('view.label')}>
      <button
        type="button"
        className="dmx-button dmx-icon-button"
        aria-label={t('view.zoomOut')}
        title={t('view.zoomOut')}
        onClick={() => canvas.current?.zoomOut()}
      >
        <Icon name="zoom-out" />
      </button>
      <button
        type="button"
        className="dmx-button dmx-icon-button"
        aria-label={t('view.zoomIn')}
        title={t('view.zoomIn')}
        onClick={() => canvas.current?.zoomIn()}
      >
        <Icon name="zoom-in" />
      </button>
      <button
        type="button"
        className="dmx-button dmx-icon-button"
        aria-pressed={minimapShown}
        aria-label={t('view.minimap')}
        title={t('view.minimapTitle', { key: MINIMAP_KEY })}
        onClick={() => {
          toggleMinimap(store);
          refocus();
        }}
      >
        <Icon name="map" />
      </button>
      <button
        type="button"
        className="dmx-button"
        title={t('view.fitTitle')}
        onClick={() => {
          canvas.current?.fit();
          refocus();
        }}
      >
        <Icon name="maximize" />
        {t('view.fit')}
      </button>
    </div>
  );
}
