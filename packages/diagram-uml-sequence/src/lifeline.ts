// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Hvor en pil møder livslinjen: på kanten af en aktiv bjælke, ellers på linjen. */

export interface LifelineBar {
  readonly participant: string;
  readonly top: number;
  readonly bottom: number;
  readonly depth: number;
}

/**
 * Dybden af den bjælke der bestemmer kanten ved `y`, eller null hvis der ingen er. `outer` vælger den
 * yderste bjælke: en indkommende pilespids skal ligge uden for de andre, ellers skjules den af dem og
 * ligner en lodret streg. Ellers er det den inderste bjælke.
 */
export function barDepthAt(
  bars: readonly LifelineBar[],
  id: string,
  y: number,
  pick: 'outer' | 'inner',
): number | null {
  const depths = bars
    .filter((b) => b.participant === id && b.top <= y && y <= b.bottom)
    .map((b) => b.depth);
  if (depths.length === 0) return null;
  return pick === 'outer' ? Math.min(...depths) : Math.max(...depths);
}
