// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { routeLoop, type LoopSide } from './loops';
import type { Outline } from './relations';

const W = 120;
const H = 40;
const node = { id: 'a', x: 100, y: 100, width: W, height: H } as unknown as Outline;
const style = { lineStyle: 'solid' } as never;
const labels = { label: 'open', sourceLabel: '', targetLabel: '' };

function endsOf(side: LoopSide) {
  const g = routeLoop(node, side, style, labels, 56);
  return { source: g.sourcePoint, target: g.targetPoint };
}

describe('tilstandens selvløkke', () => {
  const sides: LoopSide[] = ['top', 'right', 'bottom', 'left'];

  it.each(sides)('forlader og vender tilbage med synlig afstand (%s)', (side) => {
    const { source, target } = endsOf(side);
    const gap = Math.hypot(source.x - target.x, source.y - target.y);
    // Mindst en fjerdedel af siden, så pilespidsen og udgangen kan ses.
    const span = side === 'top' || side === 'bottom' ? W : H;
    expect(gap).toBeGreaterThanOrEqual(0.25 * span);
  });
});
