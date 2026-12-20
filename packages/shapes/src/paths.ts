// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Hjælpere til SVG-stier i et felt på w×h. Tal rundes, så markup er kort og ens på alle maskiner. */

export const r = (n: number): string => String(Math.round(n * 100) / 100);

/** En lukket polygon gennem punkterne. */
export const polygon = (points: readonly (readonly [number, number])[]): string =>
  `M${points.map(([x, y]) => `${r(x)} ${r(y)}`).join(' L')} Z`;

/** En cirkel (eller ellipse, når rx og ry angives) med centrum i (cx, cy). */
export function circle(cx: number, cy: number, radius: number, rx = radius, ry = radius): string {
  return `M${r(cx - rx)} ${r(cy)} A${r(rx)} ${r(ry)} 0 1 0 ${r(cx + rx)} ${r(cy)} A${r(rx)} ${r(ry)} 0 1 0 ${r(cx - rx)} ${r(cy)} Z`;
}

/** En femtakket stjerne med ydre radius `outer`. */
export function star(cx: number, cy: number, outer: number): string {
  const inner = outer * 0.45;
  const points: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return polygon(points);
}
