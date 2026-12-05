// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ColorChoice, Rect } from '@schemawerk/core';

/** Minikortet: altid til, altid fra, eller automatisk når hele diagrammet ikke er synligt. */
export type MinimapMode = 'auto' | 'always' | 'never';

export const MINIMAP_MODES: readonly MinimapMode[] = ['auto', 'always', 'never'];

/** Udsnittet: transformationen [x, y, zoom] og lærredets størrelse i skærmpixels. */
export interface MinimapView {
  readonly transform: readonly [number, number, number];
  readonly width: number;
  readonly height: number;
}

/** Om hele diagrammet (i diagramkoordinater) ligger inden for udsnittet. */
export function wholeDiagramVisible(bounds: Rect, view: MinimapView): boolean {
  const [x, y, zoom] = view.transform;
  const left = bounds.x * zoom + x;
  const top = bounds.y * zoom + y;
  return (
    left >= 0 &&
    top >= 0 &&
    left + bounds.width * zoom <= view.width &&
    top + bounds.height * zoom <= view.height
  );
}

/** Vises minikortet nu? Automatisk tilstand vises når noget af diagrammet ligger uden for udsnittet. */
export function minimapShown(mode: MinimapMode, bounds: Rect | null, view: MinimapView): boolean {
  if (mode === 'always') return true;
  if (mode === 'never') return false;
  return bounds !== null && !wholeDiagramVisible(bounds, view);
}

/** Knappen og genvejen skifter: er minikortet synligt, skjules det; ellers vises det altid. */
export function nextMinimapMode(shown: boolean): MinimapMode {
  return shown ? 'never' : 'always';
}

/** Farven på et element: elementets egen palet-farve (lys eller mørk), ellers en neutral. */
export function minimapFill(choice: ColorChoice | undefined, dark: boolean): string {
  if (!choice) return 'var(--dmx-minimap-node)';
  return dark ? choice.dark : choice.light;
}

/** Slår elementets palet-id op i diagramtypens farver. Ukendte id'er giver ingen farve. */
export function choiceFor(
  id: unknown,
  choices: readonly ColorChoice[] | undefined,
): ColorChoice | undefined {
  if (typeof id !== 'string') return undefined;
  return choices?.find((c) => c.id === id);
}
