// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Rect } from '@schemawerk/core';
import type { Style } from './draw-style';
import type { FontSet, Run } from './font-set';
import { intersect, transformRect, type Matrix } from './matrix';

export interface TextContext {
  readonly doc: PDFKit.PDFDocument;
  readonly fonts: FontSet;
  /** Fra elementets koordinater til sidens, og det synlige område på siden. */
  readonly matrix: Matrix;
  readonly clip: Rect;
}

/** Lodret forskydning fra den angivne y til grundlinjen. */
function baselineShift(fonts: FontSet, style: Style): number {
  const { font } = fonts.get('regular');
  const scale = style.fontSize / font.unitsPerEm;
  if (style.baseline === 'central' || style.baseline === 'middle')
    return ((font.ascent + font.descent) / 2) * scale;
  return style.baseline === 'hanging' ? font.ascent * 0.8 * scale : 0;
}

/**
 * Glorien bag en tekst tegnes som omrids af bogstaverne, ikke som tekst, så teksten kun står én
 * gang i PDF'en (søgning og kopiering).
 */
function halo(context: TextContext, run: Run, x: number, y: number, style: Style): void {
  const { doc, fonts } = context;
  const { font } = fonts.get(run.face);
  const scale = style.fontSize / font.unitsPerEm;
  const layout = font.layout(run.text);
  doc.save();
  doc.translate(x, y).scale(scale, -scale);
  let pen = 0;
  layout.glyphs.forEach((glyph, i) => {
    const d = glyph.path.toSVG();
    if (d) {
      doc.save().translate(pen, 0).path(d);
      doc
        .lineWidth(style.strokeWidth / scale)
        .lineJoin('round')
        .strokeColor(style.stroke, style.opacity)
        .undash()
        .stroke();
      doc.restore();
    }
    pen += layout.positions[i]?.xAdvance ?? 0;
  });
  doc.restore();
}

/** Tegner et tekstelement med de indlejrede skrifter, så teksten kan markeres og søges. */
export function drawText(
  context: TextContext,
  raw: string,
  at: { x: number; y: number },
  style: Style,
  registered: (run: Run) => string,
): void {
  const { doc, fonts, matrix, clip } = context;
  const content = raw.replace(/\s+/g, ' ').trim();
  if (!content) return;
  const runs = fonts.runs(content, style.fontWeight, style.italic);
  const widths = runs.map((run) => fonts.runWidth(run, style.fontSize));
  const total = widths.reduce((sum, w) => sum + w, 0);
  const shift = style.anchor === 'middle' ? total / 2 : style.anchor === 'end' ? total : 0;
  let x = at.x - shift;
  const y = at.y + baselineShift(fonts, style);
  // Tekst uden for sidens udsnit udelades, så en søgning ikke finder skjult tekst på nabosider.
  const box = { x, y: y - style.fontSize, width: total, height: style.fontSize * 1.3 };
  const visible = intersect(transformRect(matrix, box), clip);
  if (visible.width <= 0 || visible.height <= 0) return;
  runs.forEach((run, i) => {
    if (style.halo && style.stroke !== 'none') halo(context, run, x, y, style);
    if (style.fill !== 'none') {
      doc.font(registered(run)).fontSize(style.fontSize);
      doc.fillColor(style.fill, style.fillOpacity * style.opacity);
      doc.text(run.text, x, y, { lineBreak: false, baseline: 'alphabetic' });
    }
    x += widths[i] ?? 0;
  });
}
