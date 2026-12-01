// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { DEFAULT_IMAGE_WIDTH, type DiagramDocument, type DiagramNode } from '@schemawerk/core';

/**
 * Et mind map-nodes billede: én pr. node, vist over teksten. Bredden gemmes som `imageWidth` (i diagrammet);
 * højden følger billedets højde/bredde-forhold. Billedet står i dokumentets assets.
 */

export const IMAGE_GAP = 6;
export const IMAGE_MAX_WIDTH = DEFAULT_IMAGE_WIDTH;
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
      : Math.min(asset.width, IMAGE_MAX_WIDTH);
  const width = requested;
  return { id, width, height: Math.max(1, Math.round((width * asset.height) / asset.width)) };
}
