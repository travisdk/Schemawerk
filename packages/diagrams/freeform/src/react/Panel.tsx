// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState, type PointerEvent } from 'react';
import type { EditorContext, Point, Rect } from '@schemawerk/core';
import { useEditor, useEditorStore } from '@schemawerk/editor';
import { shapeLabel, shapeParts, SHAPE_IDS, type ShapeId } from '@schemawerk/shapes';
import { addIconEffect, addLineEffect, addShapeEffect } from '../effects';
import { t } from '../messages';
import { AppearanceForm } from './Appearance';

type Pick = ShapeId | 'icon' | 'free-line';

/** Knapper uden et omrids at tegne: tekstboksen, ikonet og den frie linje. */
const GLYPH: Partial<Record<Pick, string>> = { text: 'T', icon: '★', 'free-line': '╱' };

/** Et lille billede af figuren på paletteknappen. */
function Preview({ shape }: { shape: ShapeId }) {
  const w = 44;
  const h = shape === 'line' ? 6 : 28;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {shapeParts(shape, w - 4, h - 4).map((part, i) => (
        <path
          key={i}
          d={part.d}
          transform="translate(2 2)"
          className={part.fill ? 'ff-pal-fill' : 'ff-pal-line'}
        />
      ))}
    </svg>
  );
}

const LABEL = (pick: Pick): string =>
  pick === 'icon' ? t('palette.icon') : pick === 'free-line' ? t('palette.line') : shapeLabel(pick);

/** Diagramkoordinater for et skærmpunkt over lærredet; null uden for lærredet. */
function toFlow(e: { clientX: number; clientY: number }, vp: Rect | undefined): Point | null {
  const r = document.querySelector('.dmx-canvas')?.getBoundingClientRect();
  if (!r || !vp) return null;
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    return null;
  return {
    x: vp.x + ((e.clientX - r.left) / r.width) * vp.width,
    y: vp.y + ((e.clientY - r.top) / r.height) * vp.height,
  };
}

/** Klikket efter et træk må ikke tilføje endnu en figur. */
function swallowNextClick() {
  const stop = (c: MouseEvent) => c.stopPropagation();
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
}

interface Drag {
  readonly pick: Pick;
  readonly at: Point;
}

/** Tryk, træk og slip fra paletten: `drag` er figuren under musen, `down` starter trækket. */
function usePaletteDrag(add: (pick: Pick, at: Point) => void) {
  const store = useEditorStore();
  const [drag, setDrag] = useState<Drag | null>(null);
  const down = (pick: Pick) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const origin = { x: e.clientX, y: e.clientY };
    let moved = false;
    const move = (m: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - origin.x, m.clientY - origin.y) < 5) return;
      moved = true;
      setDrag({ pick, at: { x: m.clientX, y: m.clientY } });
    };
    const up = (u: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(null);
      const at = moved ? toFlow(u, store.getState().viewport ?? undefined) : null;
      if (!at) return;
      add(pick, at);
      swallowNextClick();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return { drag, down };
}

const Glyph = ({ pick }: { pick: Pick }) =>
  GLYPH[pick] ? (
    <span className="ff-pal-glyph">{GLYPH[pick]}</span>
  ) : (
    <Preview shape={pick as ShapeId} />
  );

const effectFor = (ctx: EditorContext, pick: Pick, at?: Point) =>
  pick === 'icon'
    ? addIconEffect(ctx, at)
    : pick === 'free-line'
      ? addLineEffect(ctx, at)
      : addShapeEffect(ctx, pick, at);

/**
 * Figurpaletten: en figur trækkes ud på lærredet, eller tilføjes midt i udsnittet med et klik eller med
 * tastaturet (Enter eller mellemrum).
 */
function Palette() {
  const store = useEditorStore();
  const add = (pick: Pick, at?: Point) => {
    const state = store.getState();
    state.dispatch(effectFor(state.context(), pick, at));
  };
  const { drag, down } = usePaletteDrag(add);
  const picks: Pick[] = [...SHAPE_IDS, 'icon', 'free-line'];
  return (
    <section aria-label={t('panel.shapes')}>
      <h3>{t('panel.shapes')}</h3>
      <div className="ff-palette" role="group" aria-label={t('panel.shapes')}>
        {picks.map((pick) => (
          <button
            key={pick}
            type="button"
            className="ff-pal-item"
            data-pick={pick}
            title={LABEL(pick)}
            aria-label={LABEL(pick)}
            onPointerDown={down(pick)}
            onClick={() => add(pick)}
          >
            <Glyph pick={pick} />
          </button>
        ))}
      </div>
      {drag && (
        <div className="ff-ghost" style={{ left: drag.at.x, top: drag.at.y }} aria-hidden="true">
          <Glyph pick={drag.pick} />
        </div>
      )}
    </section>
  );
}

/** Panelet ved siden af lærredet: figurpaletten og udseendet for det markerede. */
export function FreeformPanel() {
  const empty = useEditor((s) => s.doc.nodes.length === 0);
  return (
    <div className="ff-panel">
      <Palette />
      {empty && <p className="ff-hint">{t('panel.emptyHint')}</p>}
      <AppearanceForm />
    </div>
  );
}
