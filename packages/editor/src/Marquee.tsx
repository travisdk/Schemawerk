// Copyright (c) 2026 Henrik Juhl. All rights reserved.
export interface MarqueeRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Markeringsfirkanten mens der trækkes (klientkoordinater, omregnet til lærredet). */
export function MarqueeBox({
  marquee,
  wrapper,
}: {
  marquee: MarqueeRect;
  wrapper: HTMLElement | null;
}) {
  const origin = wrapper?.getBoundingClientRect() ?? { left: 0, top: 0 };
  return (
    <div
      className="dmx-marquee"
      data-testid="marquee"
      style={{
        left: Math.min(marquee.x0, marquee.x1) - origin.left,
        top: Math.min(marquee.y0, marquee.y1) - origin.top,
        width: Math.abs(marquee.x1 - marquee.x0),
        height: Math.abs(marquee.y1 - marquee.y0),
      }}
    />
  );
}
