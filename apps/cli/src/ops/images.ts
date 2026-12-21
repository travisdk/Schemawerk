// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import {
  addImageCommand,
  composite,
  DEFAULT_IMAGE_WIDTH,
  imageDimensions,
  makeAsset,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_SIDE,
  sanitizeSvgReport,
  setNodeImageCommand,
  sniffImageMime,
  type DiagramDocument,
  type ImageAsset,
} from '@schemawerk/core';
import { UserError } from '../types';
import { applyCommand } from './context';
import { resolveNode } from './resolve';

/** Diagramtyper der kan have billeder (samme liste som i værterne). */
const IMAGE_TYPES = ['mindmap', 'freeform'];

/**
 * Læser en billedfil og klargør den som dokumentets billede. CLI'en kan ikke nedskalere, så filer der er for
 * store (over 2 MB eller over 2048 px på længste side) afvises med en besked om at gøre dem mindre.
 */
export function imageFromFile(path: string): { id: string; asset: ImageAsset; width: number } {
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(readFileSync(path));
  } catch (error) {
    throw new UserError(`Cannot read ${path}: ${(error as Error).message}`);
  }
  const mime = sniffImageMime(bytes);
  if (!mime) throw new UserError(`${path} is not a PNG, JPEG, WebP, GIF or SVG image.`);
  let clean = bytes;
  if (mime === 'image/svg+xml') {
    const report = sanitizeSvgReport(new TextDecoder().decode(bytes));
    if (!report) throw new UserError(`${path} is not a clean SVG image.`);
    clean = new TextEncoder().encode(report.svg);
  }
  if (clean.length > MAX_IMAGE_BYTES)
    throw new UserError(
      `${path} is larger than 2 MB (${(clean.length / 1_000_000).toFixed(1)} MB). Make it smaller (fewer pixels or stronger compression) and try again.`,
    );
  const size = imageDimensions(clean, mime) ?? {
    width: DEFAULT_IMAGE_WIDTH,
    height: DEFAULT_IMAGE_WIDTH,
  };
  if (Math.max(size.width, size.height) > MAX_IMAGE_SIDE)
    throw new UserError(
      `${path} is ${size.width}×${size.height} px; the longest side must be at most ${MAX_IMAGE_SIDE} px. Resize it and try again.`,
    );
  const { id, asset } = makeAsset(clean, mime, size.width, size.height);
  return { id, asset, width: Math.min(size.width, DEFAULT_IMAGE_WIDTH) };
}

/** Sætter (eller fjerner, når path er null) billedet på en node. Én handling, som kan fortrydes i appen. */
export function setNodeImage(
  doc: DiagramDocument,
  nodeRef: string,
  path: string | null,
): DiagramDocument {
  if (!IMAGE_TYPES.includes(doc.diagramType))
    throw new UserError(`Diagram type "${doc.diagramType}" cannot have images.`);
  const nodeId = resolveNode(doc, nodeRef);
  if (path === null)
    return applyCommand(
      doc,
      setNodeImageCommand(nodeId, null, undefined, 'Remove image'),
      'Remove image',
    );
  const { id, asset, width } = imageFromFile(path);
  const command = composite('Set image', [
    addImageCommand(doc, id, asset, 'Set image'),
    setNodeImageCommand(nodeId, id, width, 'Set image'),
  ]);
  return applyCommand(doc, command, 'Set image');
}
