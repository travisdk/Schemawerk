// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { DEFAULT_IMAGE_WIDTH } from './images';
import type { DiagramDocument, DiagramNode } from './model';

/**
 * Et elements billede: ét pr. node. Bredden gemmes som `imageWidth` (i diagrammet); højden følger
 * billedets højde/bredde-forhold. Billedet står i dokumentets assets.
 */
export const IMAGE_MIN_WIDTH = 32;

export interface NodeImage {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

export function clampImageWidth(width: number): number {
  return Math.round(Math.min(2048, Math.max(IMAGE_MIN_WIDTH, width)));
}

/** Billedet der vises i noden, med størrelse; null hvis noden ikke har et billede eller det mangler. */
export function nodeImage(doc: DiagramDocument, node: DiagramNode | undefined): NodeImage | null {
  const id = node?.data.image;
  if (typeof id !== 'string') return null;
  const asset = doc.assets?.[id];
  if (!asset) return null;
  const requested =
    typeof node?.data.imageWidth === 'number'
      ? clampImageWidth(node.data.imageWidth)
      : Math.min(asset.width, DEFAULT_IMAGE_WIDTH);
  const width = requested;
  return { id, width, height: Math.max(1, Math.round((width * asset.height) / asset.width)) };
}
