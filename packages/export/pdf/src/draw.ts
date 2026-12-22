// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Rect } from '@schemawerk/core';
import SVGtoPDF from 'svg-to-pdfkit';
import { drawShape, isShape } from './draw-shapes';
import { INITIAL_STYLE, styleOf, type Style } from './draw-style';
import { drawText } from './draw-text';
import { faceFor } from './faces';
import type { FontSet, Run } from './font-set';
import type { PdfImage } from './images';
import {
  IDENTITY,
  intersect,
  multiply,
  parseTransform,
  transformRect,
  type Matrix,
} from './matrix';
import type { SvgElement } from './svg-tree';

export interface Surface {
  readonly doc: PDFKit.PDFDocument;
  readonly fonts: FontSet;
  readonly images: ReadonlyMap<string, PdfImage>;
  /** Gør snittet klar i PDF'en og returnerer dets navn. */
  readonly register: (run: Pick<Run, 'face'>) => string;
}

interface Frame {
  readonly style: Style;
  readonly matrix: Matrix;
  readonly clip: Rect;
}

const num = (value: string | undefined) => Number.parseFloat(value ?? '') || 0;

function drawImage(surface: Surface, a: SvgElement['attrs']): void {
  const image = surface.images.get(a.href ?? '');
  if (!image) return;
  const [x, y, width, height] = [num(a.x), num(a.y), num(a.width), num(a.height)];
  if (image.kind === 'raster') {
    surface.doc.image(image.bytes as Buffer, x, y, {
      fit: [width, height],
      align: 'center',
      valign: 'center',
    });
    return;
  }
  SVGtoPDF(surface.doc, image.text, x, y, {
    width,
    height,
    assumePt: true,
    preserveAspectRatio: 'xMidYMid meet',
    fontCallback: (_family: string, bold: boolean, italic: boolean) =>
      surface.register({ face: faceFor(bold ? 700 : 400, italic) }),
  });
}

function drawChildren(surface: Surface, element: SvgElement, frame: Frame): void {
  for (const child of element.children) drawElement(surface, child, frame);
}

/** En indlejret <svg>: eget udsnit (viewBox) i et rektangel, som indholdet klippes til. */
function drawNested(surface: Surface, element: SvgElement, frame: Frame): void {
  const a = element.attrs;
  const box = { x: num(a.x), y: num(a.y), width: num(a.width), height: num(a.height) };
  const [vx = 0, vy = 0, vw = box.width, vh = box.height] = (a.viewBox ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map(Number);
  if (box.width <= 0 || box.height <= 0 || vw <= 0 || vh <= 0) return;
  const sx = box.width / vw;
  const sy = box.height / vh;
  const inner: Matrix = [sx, 0, 0, sy, box.x - vx * sx, box.y - vy * sy];
  surface.doc.save();
  surface.doc.rect(box.x, box.y, box.width, box.height).clip();
  surface.doc.transform(...inner);
  drawChildren(surface, element, {
    style: frame.style,
    matrix: multiply(frame.matrix, inner),
    clip: intersect(frame.clip, transformRect(frame.matrix, box)),
  });
  surface.doc.restore();
}

function drawElement(surface: Surface, element: SvgElement, parent: Frame): void {
  const { name, attrs } = element;
  if (name === 'defs' || name === 'title' || name === 'style') return;
  const style = styleOf(parent.style, attrs);
  const own = attrs.transform ? parseTransform(attrs.transform) : IDENTITY;
  const frame = { style, matrix: multiply(parent.matrix, own), clip: parent.clip };
  surface.doc.save();
  if (attrs.transform) surface.doc.transform(...own);
  if (name === 'svg') drawNested(surface, element, frame);
  else if (name === 'g') drawChildren(surface, element, frame);
  else if (isShape(name)) drawShape(surface.doc, name, attrs, style);
  else if (name === 'image') drawImage(surface, attrs);
  else if (name === 'text')
    drawText(
      { ...surface, matrix: frame.matrix, clip: frame.clip },
      element.text,
      { x: num(attrs.x), y: num(attrs.y) },
      style,
      surface.register,
    );
  surface.doc.restore();
}

/** Tegner en side-SVG på den aktuelle PDF-side. */
export function drawPage(surface: Surface, page: SvgElement, size: Rect): void {
  drawChildren(surface, page, {
    style: styleOf(INITIAL_STYLE, page.attrs),
    matrix: IDENTITY,
    clip: size,
  });
}
