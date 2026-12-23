// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, type PointerEventHandler, type RefObject } from 'react';
import type { PaletteItem, Point, SidePanelSpec } from '@schemawerk/core';
import type { CanvasHandle } from '../canvas-types';
import { useEditor, useEditorStore } from '../context';
import { t } from '../messages';
import { PalettePreview } from './PalettePreview';
import { usePaletteDrag } from './usePaletteDrag';
import { useEditorContext } from './useEditorContext';

/**
 * Paletten: et element trækkes ud på lærredet, eller tilføjes midt i udsnittet med et klik eller med
 * tastaturet (Enter eller mellemrum). Det der ikke må tilføjes nu, er gråt og forklarer hvorfor.
 */
export function PanelPalette({
  spec,
  canvas,
}: {
  readonly spec: SidePanelSpec;
  readonly canvas: RefObject<CanvasHandle | null>;
}) {
  const store = useEditorStore();
  const ctx = useEditorContext();
  const why = useId();
  const loaded = useEditor((s) => s.loadCount);
  const add = (item: PaletteItem, at?: Point) => {
    const state = store.getState();
    if (item.disabledReason?.(state.context())) return;
    state.dispatch(item.add(state.context(), at));
  };
  const { drag, down } = usePaletteDrag(canvas, add);
  const title = spec.paletteTitle ?? t('panel.add');
  return (
    <section key={loaded} aria-label={title}>
      <h3>{title}</h3>
      <div
        className={['dmx-palette', spec.showLabels && 'dmx-palette-named', spec.paletteClassName]
          .filter(Boolean)
          .join(' ')}
        role="group"
        aria-label={title}
      >
        {spec.palette.map((item) => {
          const reason = item.disabledReason?.(ctx);
          return (
            <PaletteButton
              key={item.id}
              item={item}
              reason={reason}
              named={spec.showLabels === true}
              describedBy={why + item.id}
              onPointerDown={reason ? undefined : down(item)}
              onClick={() => add(item)}
            />
          );
        })}
      </div>
      {drag && (
        <div className="dmx-ghost" style={{ left: drag.at.x, top: drag.at.y }} aria-hidden="true">
          <PalettePreview preview={drag.item.preview} />
        </div>
      )}
    </section>
  );
}

function PaletteButton({
  item,
  reason,
  named,
  describedBy,
  onPointerDown,
  onClick,
}: {
  readonly item: PaletteItem;
  readonly reason: string | undefined;
  readonly named: boolean;
  readonly describedBy: string;
  readonly onPointerDown: PointerEventHandler<HTMLButtonElement> | undefined;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="dmx-pal-item"
      data-pick={item.id}
      title={reason ? `${item.label}: ${reason}` : item.label}
      aria-label={item.label}
      {...(reason ? { 'aria-disabled': true, 'aria-describedby': describedBy } : {})}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      <PalettePreview preview={item.preview} />
      {named && <span className="dmx-pal-name">{item.label}</span>}
      {reason && (
        <span id={describedBy} className="dmx-visually-hidden">
          {reason}
        </span>
      )}
    </button>
  );
}
