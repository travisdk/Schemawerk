// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/** De nedarvede præsentationsattributter vores eksporter bruger. */
export interface Style {
  readonly fill: string;
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly dash: readonly number[];
  readonly linecap: 'butt' | 'round' | 'square';
  readonly linejoin: 'miter' | 'round' | 'bevel';
  readonly fillOpacity: number;
  readonly strokeOpacity: number;
  readonly opacity: number;
  readonly fontSize: number;
  readonly fontWeight: number;
  readonly italic: boolean;
  readonly anchor: string;
  readonly baseline: string;
  /** `paint-order="stroke"`: stregen er en glorie bag teksten. */
  readonly halo: boolean;
}

export const INITIAL_STYLE: Style = {
  fill: '#000000',
  stroke: 'none',
  strokeWidth: 1,
  dash: [],
  linecap: 'butt',
  linejoin: 'miter',
  fillOpacity: 1,
  strokeOpacity: 1,
  opacity: 1,
  fontSize: 16,
  fontWeight: 400,
  italic: false,
  anchor: 'start',
  baseline: 'auto',
  halo: false,
};

const number = (value: string | undefined, fallback: number) => {
  const parsed = Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : fallback;
};

const text = <T extends string>(value: string | undefined, fallback: T) =>
  (value as T | undefined) ?? fallback;

/** Elementets stil: forælderens, overskrevet af elementets attributter. */
export function styleOf(parent: Style, a: Readonly<Record<string, string>>): Style {
  return {
    fill: text(a.fill, parent.fill),
    stroke: text(a.stroke, parent.stroke),
    strokeWidth: number(a['stroke-width'], parent.strokeWidth),
    dash: a['stroke-dasharray']
      ? a['stroke-dasharray']
          .split(/[\s,]+/)
          .map(Number)
          .filter((v) => v > 0)
      : parent.dash,
    linecap: text(a['stroke-linecap'] as Style['linecap'] | undefined, parent.linecap),
    linejoin: text(a['stroke-linejoin'] as Style['linejoin'] | undefined, parent.linejoin),
    fillOpacity: number(a['fill-opacity'], parent.fillOpacity),
    strokeOpacity: number(a['stroke-opacity'], parent.strokeOpacity),
    // Gruppers gennemsigtighed ganges sammen.
    opacity: parent.opacity * number(a.opacity, 1),
    fontSize: number(a['font-size'], parent.fontSize),
    fontWeight: number(a['font-weight'], parent.fontWeight),
    italic: a['font-style'] ? a['font-style'] === 'italic' : parent.italic,
    anchor: text(a['text-anchor'], parent.anchor),
    baseline: text(a['dominant-baseline'], parent.baseline),
    halo: a['paint-order'] ? a['paint-order'].startsWith('stroke') : parent.halo,
  };
}
