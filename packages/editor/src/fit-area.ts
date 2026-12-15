// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/** Det der ligger oven på lærredets nederste kant: tastaturtip, zoomknapper og minikort. */
const BOTTOM_OVERLAYS = '.dmx-hints, .dmx-view-controls, .dmx-minimap';
/** Luft mellem det nederste element og det der dækker. */
const OVERLAY_GAP = 12;

export interface FitBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** En overlejring nederst, målt fra lærredets venstre og nederste kant. */
export interface Overlay {
  readonly left: number;
  readonly right: number;
  /** Hvor højt den rager op fra lærredets nederste kant, med luft. */
  readonly inset: number;
}

export interface FitOptions {
  readonly width: number;
  readonly height: number;
  readonly padding: number;
  readonly step: number;
  readonly min: number;
  readonly max: number;
}

/** De synlige overlejringer nederst på lærredet. */
export function bottomOverlaysOf(canvas: HTMLElement): Overlay[] {
  const stage = canvas.closest('.dmx-stage') ?? canvas;
  const frame = canvas.getBoundingClientRect();
  const found: Overlay[] = [];
  stage.querySelectorAll(BOTTOM_OVERLAYS).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0)
      found.push({
        left: r.left - frame.left,
        right: r.right - frame.left,
        inset: frame.bottom - r.top + OVERLAY_GAP,
      });
  });
  return found;
}

function place(bounds: FitBounds, options: FitOptions, inset: number) {
  const { width, height, padding, step, min, max } = options;
  const visibleHeight = Math.max(1, height - inset);
  const exact = Math.min(
    (width - padding * 2) / Math.max(bounds.width, 1),
    (visibleHeight - padding * 2) / Math.max(bounds.height, 1),
  );
  const stepped = Math.floor(exact / step + 1e-9) * step;
  const zoom = Math.min(max, Math.max(min, stepped || exact));
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const centered = visibleHeight / 2 - cy * zoom;
  // Rummes diagrammet ikke selv ved mindste zoom, ligger toppen ved kanten, ikke midt i det synlige.
  const fits = bounds.height * zoom <= visibleHeight - padding * 2 + 1e-6;
  return { x: width / 2 - cx * zoom, y: fits ? centered : padding - bounds.y * zoom, zoom };
}

/**
 * Zoom og placering, så `bounds` ligger midt i den del af lærredet der ikke er dækket. Kun de
 * overlejringer, som diagrammet faktisk kommer til at ligge ud for vandret, tæller med.
 */
export function fitInto(bounds: FitBounds, overlays: readonly Overlay[], options: FitOptions) {
  const used = new Set<Overlay>();
  let view = place(bounds, options, 0);
  for (let i = 0; i <= overlays.length; i++) {
    const left = view.x + bounds.x * view.zoom;
    const right = left + bounds.width * view.zoom;
    const hit = overlays.filter((o) => o.left < right && o.right > left && !used.has(o));
    if (hit.length === 0) break;
    hit.forEach((o) => used.add(o));
    view = place(bounds, options, Math.max(...[...used].map((o) => o.inset)));
  }
  return view;
}
