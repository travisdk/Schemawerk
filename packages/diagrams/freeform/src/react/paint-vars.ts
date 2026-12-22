// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties } from 'react';
import type { Appearance } from '../appearance';
import { dashArray, paintFor } from '../paint';

/** Farverne for begge temaer som CSS-variabler; stilarket vælger dem, der gælder. */
export function paintVars(a: Appearance): CSSProperties {
  const vars: Record<string, string> = {};
  for (const [key, part, name] of [
    ['fill', 'fill', 'fill'],
    ['stroke', 'line', 'stroke'],
  ] as const) {
    if (a[key] === undefined) continue;
    vars[`--ff-light-${name}`] = paintFor(a[key], 'light', part, '');
    vars[`--ff-dark-${name}`] = paintFor(a[key], 'dark', part, '');
  }
  return vars as CSSProperties;
}

/** Stregens tykkelse, mønster og gennemsigtighed som stil. */
export function strokeStyle(a: Appearance, dash: unknown): CSSProperties {
  const width = typeof a.strokeWidth === 'number' ? a.strokeWidth : 1.4;
  const pattern = dashArray(dash, width);
  return {
    strokeWidth: width,
    ...(pattern ? { strokeDasharray: pattern } : {}),
    ...(dash === 'dotted' ? { strokeLinecap: 'round' as const } : {}),
  };
}
