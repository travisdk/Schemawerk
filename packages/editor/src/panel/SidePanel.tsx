// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import type { CanvasHandle } from '../canvas-types';
import { useEditor } from '../context';
import { t } from '../messages';
import { usePreferences } from '../preferences';
import { PanelPalette } from './PanelPalette';
import { PanelProperties } from './PanelProperties';
import { panelId, takeFocusRequest, toggleSidePanel } from './panel-focus';

interface Props {
  readonly label: string;
  /** Giver tastaturet tilbage til lærredet. */
  readonly refocus: () => void;
  readonly canvas: RefObject<CanvasHandle | null>;
}

/**
 * Tab flytter fokus mellem panelets felter (på lærredet skifter den markering), og Escape går tilbage
 * til lærredet.
 */
const keysFor = (refocus: () => void) => (e: KeyboardEvent<HTMLElement>) => {
  if (e.key === 'Tab') e.stopPropagation();
  if (e.key !== 'Escape') return;
  e.preventDefault();
  e.stopPropagation();
  refocus();
};

/** Paletten og egenskaberne; foldet sammen er der kun knappen til at åbne igen. */
export function SidePanel({ label, refocus, canvas }: Props) {
  const spec = useEditor((s) => s.type.sidePanel);
  const empty = useEditor((s) => s.doc.nodes.length === 0);
  const open = usePreferences().sidePanel;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open && takeFocusRequest())
      panel.current?.querySelector<HTMLElement>('[data-pick]')?.focus();
  }, [open]);
  if (!spec) return null;
  const toggleLabel = t(open ? 'panel.hide' : 'panel.show');
  return (
    <aside
      ref={panel}
      id={panelId}
      className={open ? 'dmx-panel' : 'dmx-panel dmx-panel-closed'}
      aria-label={label}
      onKeyDown={keysFor(refocus)}
    >
      <button
        type="button"
        className="dmx-panel-toggle"
        aria-expanded={open}
        aria-label={toggleLabel}
        title={`${toggleLabel} (Alt+B)`}
        onClick={() => toggleSidePanel(false)}
      >
        {open ? '‹' : '›'}
      </button>
      {open && (
        <>
          <PanelPalette spec={spec} canvas={canvas} />
          {empty && spec.emptyCanvasHint && (
            <p className="dmx-panel-hint">{spec.emptyCanvasHint}</p>
          )}
          <PanelProperties spec={spec} />
        </>
      )}
    </aside>
  );
}
