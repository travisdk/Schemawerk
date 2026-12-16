// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EdgeSide, Rect } from '@schemawerk/core';

export type ErSide = 'left' | 'right';

const only = (wanted: EdgeSide | undefined): ErSide | undefined =>
  wanted === 'left' || wanted === 'right' ? wanted : undefined;

/**
 * Siderne linjen går ud af i de to ender: kun venstre eller højre (ved den koblede række). Uden et valg
 * vender hver ende mod den anden tabels midte, så linjen skifter side, når en tabel flyttes; en side
 * brugeren har valgt (`wanted`, gemt i filen) ligger fast.
 */
export function erSides(
  a: Rect,
  b: Rect,
  wanted: readonly [EdgeSide | undefined, EdgeSide | undefined] = [undefined, undefined],
): readonly [ErSide, ErSide] {
  const [ca, cb] = [a.x + a.width / 2, b.x + b.width / 2];
  return [
    only(wanted[0]) ?? (cb < ca ? 'left' : 'right'),
    only(wanted[1]) ?? (ca < cb ? 'left' : 'right'),
  ];
}
