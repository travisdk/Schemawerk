// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Style } from './draw-style';

type Attrs = Readonly<Record<string, string>>;

const value = (a: Attrs, key: string, fallback = 0) => {
  const parsed = Number.parseFloat(a[key] ?? '');
  return Number.isFinite(parsed) ? parsed : fallback;
};

const points = (a: Attrs) =>
  (a.points ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);

function rect(doc: PDFKit.PDFDocument, a: Attrs): boolean {
  const [x, y, width, height] = [
    value(a, 'x'),
    value(a, 'y'),
    value(a, 'width'),
    value(a, 'height'),
  ];
  if (width <= 0 || height <= 0) return false;
  const radius = Math.min(value(a, 'rx', value(a, 'ry')), width / 2, height / 2);
  if (radius > 0) doc.roundedRect(x, y, width, height, radius);
  else doc.rect(x, y, width, height);
  return true;
}

function polygon(doc: PDFKit.PDFDocument, a: Attrs, closed: boolean): boolean {
  const list = points(a);
  if (list.length < 4) return false;
  doc.moveTo(list[0] ?? 0, list[1] ?? 0);
  for (let i = 2; i + 1 < list.length; i += 2) doc.lineTo(list[i] ?? 0, list[i + 1] ?? 0);
  if (closed) doc.closePath();
  return true;
}

const SHAPES: Record<string, (doc: PDFKit.PDFDocument, a: Attrs) => boolean> = {
  rect,
  circle: (doc, a) => Boolean(doc.circle(value(a, 'cx'), value(a, 'cy'), value(a, 'r'))),
  ellipse: (doc, a) =>
    Boolean(doc.ellipse(value(a, 'cx'), value(a, 'cy'), value(a, 'rx'), value(a, 'ry'))),
  line: (doc, a) =>
    Boolean(doc.moveTo(value(a, 'x1'), value(a, 'y1')).lineTo(value(a, 'x2'), value(a, 'y2'))),
  path: (doc, a) => Boolean(a.d && doc.path(a.d)),
  polyline: (doc, a) => polygon(doc, a, false),
  polygon: (doc, a) => polygon(doc, a, true),
};

/** Udfylder og/eller streger den sti der netop er bygget. */
function paint(doc: PDFKit.PDFDocument, style: Style): void {
  const fill = style.fill !== 'none' && !style.fill.startsWith('url(');
  const stroke = style.stroke !== 'none' && style.strokeWidth > 0;
  if (fill) doc.fillColor(style.fill, style.fillOpacity * style.opacity);
  if (stroke) {
    doc
      .strokeColor(style.stroke, style.strokeOpacity * style.opacity)
      .lineWidth(style.strokeWidth)
      .lineCap(style.linecap)
      .lineJoin(style.linejoin);
    if (style.dash.length > 0) doc.dash(style.dash as number[] & number, {});
    else doc.undash();
  }
  if (fill && stroke) doc.fillAndStroke();
  else if (fill) doc.fill();
  else if (stroke) doc.stroke();
  // Hverken fyld eller streg: stien skal stadig afsluttes, så den ikke følger med til det næste.
  else doc.addContent('n');
}

export const isShape = (name: string) => name in SHAPES;

export function drawShape(doc: PDFKit.PDFDocument, name: string, a: Attrs, style: Style): void {
  if (SHAPES[name]?.(doc, a)) paint(doc, style);
}
