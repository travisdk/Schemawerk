// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { BRANCH_PALETTE } from '../constants';

/** Farver i formaterne (#rrggbb, #rgb) knyttes til den nærmeste palet-farve; langt væk: ingen farve. */

const MAX_DISTANCE = 90;

function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const full = m[1]?.length === 3 ? [...(m[1] ?? '')].map((c) => c + c).join('') : (m[1] ?? '');
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

/** Palet-id for en hex-farve, eller null hvis ingen palet-farve ligger tæt nok. */
export function paletteIdFor(hex: string | undefined): string | null {
  if (!hex) return null;
  const c = rgb(hex);
  if (!c) return null;
  let best: { id: string; d: number } | null = null;
  for (const choice of BRANCH_PALETTE) {
    const p = rgb(choice.light);
    if (!p) continue;
    const d = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]);
    if (!best || d < best.d) best = { id: choice.id, d };
  }
  return best && best.d <= MAX_DISTANCE ? best.id : null;
}

/** Hex-farven (den lyse variant) for et palet-id; ukendt id giver null. */
export function hexFor(paletteId: string | null | undefined): string | null {
  return BRANCH_PALETTE.find((c) => c.id === paletteId)?.light ?? null;
}

/** Farve fra en fil: et palet-id (fra Schemawerk) eller en hex-farve (fra andre programmer). */
export function paletteFromValue(value: string | undefined): string | null {
  if (!value) return null;
  if (BRANCH_PALETTE.some((c) => c.id === value)) return value;
  return paletteIdFor(value);
}
