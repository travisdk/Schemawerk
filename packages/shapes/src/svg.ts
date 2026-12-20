// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { shapeParts, type ShapeId } from './geometry';

/** Stil for en figur i SVG-markup. */
export interface ShapeStyle {
  readonly fill: string;
  readonly stroke: string;
  readonly strokeWidth: number;
  /** Stiplet streg (dashes); udeladt: fuld. */
  readonly dash?: string;
}

/** SVG-elementer for figuren i et felt på w×h, klar til at indsættes i en <svg> eller <g>. */
export function shapeSvg(id: ShapeId, width: number, height: number, style: ShapeStyle): string {
  const dash = style.dash ? ` stroke-dasharray="${style.dash}"` : '';
  return shapeParts(id, width, height)
    .map((part) => {
      const fill = part.fill ? style.fill : 'none';
      return `<path d="${part.d}" fill="${fill}" stroke="${style.stroke}" stroke-width="${style.strokeWidth}" stroke-linejoin="round"${dash}/>`;
    })
    .join('');
}
