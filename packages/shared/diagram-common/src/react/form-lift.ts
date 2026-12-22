// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

/**
 * Hvor mange lokale px formularen skal løftes op, så den ikke går ud over den synlige kant `limit`.
 * `scale` er lærredets zoom: et lokalt løft giver `scale` skærm-px.
 */
export function liftNeeded(input: { natural: number; limit: number; scale: number }): number {
  return Math.max(0, Math.ceil((input.natural - input.limit) / input.scale));
}

/**
 * Formularen løftes op, når den ville gå ud over lærredet eller den hjælpelinje nederst, der står over det
 * (`--dmx-canvas-bottom-inset`). Returnerer ref'en til formularen og dens stil. Målt efter hver tegning;
 * state ændres kun, når løftet skifter.
 */
export function useLiftIntoView(
  minWidth: number,
): [RefObject<HTMLDivElement | null>, CSSProperties] {
  const form = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState(0);
  // Uden listen af afhængigheder, så formularen måles efter hver tegning, fordi dens indhold kan ændre højden.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- state ændres kun, når løftet faktisk skifter
  useLayoutEffect(() => {
    const el = form.current;
    const canvas = el?.closest<HTMLElement>('.react-flow');
    if (!el || !canvas) return;
    const inset = parseFloat(
      getComputedStyle(canvas).getPropertyValue('--dmx-canvas-bottom-inset'),
    );
    const limit = canvas.getBoundingClientRect().bottom - (Number.isFinite(inset) ? inset : 0);
    const rect = el.getBoundingClientRect();
    const scale = el.offsetHeight ? rect.height / el.offsetHeight : 1;
    const natural = rect.bottom + lift * scale;
    const next = liftNeeded({ natural, limit, scale });
    if (next !== lift) setLift(next);
  });
  return [form, { minWidth, ...(lift ? { transform: `translateY(${-lift}px)` } : {}) }];
}
