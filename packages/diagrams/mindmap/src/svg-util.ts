// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Små hjælpere til SVG-tegningen (skrivning af tekst og streger), delt af svg.ts og svg-node.ts. */

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function edgeStrokeWidth(depth: number): number {
  return depth <= 1 ? 3 : depth === 2 ? 2.2 : 1.6;
}

export const r = (n: number) => Math.round(n * 100) / 100;
