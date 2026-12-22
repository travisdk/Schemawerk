// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, LayoutResult, NodeLayout, SvgRenderOptions } from '@schemawerk/core';
import { parseIconId, PLACEHOLDER_MARKUP } from '@schemawerk/icons';
import {
  escapeXml,
  relationSvg,
  relationTextLayer,
  round2,
  svgOpen,
  UML_THEME,
} from '@schemawerk/diagram-common';
import { BOX_STYLE, type BoxData } from './measure';
import { t } from './messages';
import { c4NodeData, relationData, type BoundaryData, type LegendData } from './layout';
import { boundaryPaint, paintFor, type Paint } from './paint';
import { shapeSvg } from './svg-shapes';

type Theme = SvgRenderOptions['theme'];
type Icons = SvgRenderOptions['icons'];

const text = (
  value: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  fill: string,
  anchor = 'middle',
) =>
  `<text x="${round2(x)}" y="${round2(y)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="central" fill="${fill}">${escapeXml(value)}</text>`;

/** Ikonet som vektorer i et indlejret <svg>; ukendte ikoner bliver det neutrale tegn. */
function iconSvg(ref: string, at: { x: number; y: number }, color: string, icons: Icons): string {
  const id = parseIconId(ref);
  const markup = (id && icons?.get(ref)) || PLACEHOLDER_MARKUP;
  const size = BOX_STYLE.icon;
  return `<svg x="${round2(at.x)}" y="${round2(at.y)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`;
}

/** Elementets rektangel med tekst: titel, [type: teknologi] og beskrivelse, midt i boksen. */
function boxSvg(box: NodeLayout, d: BoxData, theme: Theme, icons: Icons): string[] {
  const p: Paint = paintFor(d, theme);
  const s = BOX_STYLE;
  const content =
    (d.icon ? s.icon + s.iconGap : 0) +
    d.name.length * s.nameLine +
    d.meta.length * s.metaLine +
    (d.note.length ? s.gap + d.note.length * s.noteLine : 0);
  const cx = box.x + box.width / 2;
  let y = box.y + (box.height - content) / 2;
  const out = [shapeSvg(box, d.shape, p)];
  if (d.icon) {
    out.push(iconSvg(d.icon, { x: cx - s.icon / 2, y }, p.ink, icons));
    y += s.icon + s.iconGap;
  }
  d.name.forEach((l, i) =>
    out.push(text(l, cx, y + s.nameLine * (i + 0.5), s.name.size, s.name.weight, p.ink)),
  );
  y += d.name.length * s.nameLine;
  d.meta.forEach((l, i) =>
    out.push(text(l, cx, y + s.metaLine * (i + 0.5), s.meta.size, s.meta.weight, p.ink)),
  );
  y += d.meta.length * s.metaLine + (d.note.length ? s.gap : 0);
  d.note.forEach((l, i) =>
    out.push(text(l, cx, y + s.noteLine * (i + 0.5), s.note.size, s.note.weight, p.ink)),
  );
  return out;
}

/** Grænsen: stiplet ramme med navnet øverst til venstre. */
function boundarySvg(box: NodeLayout, d: BoundaryData, theme: Theme): string[] {
  const p = boundaryPaint(theme);
  return [
    `<rect x="${round2(box.x)}" y="${round2(box.y)}" width="${round2(box.width)}" height="${round2(box.height)}" rx="12" fill="none" stroke="${p.line}" stroke-width="1.4" stroke-dasharray="6 4"/>`,
    text(d.title, box.x + 14, box.y + 16, 14, 700, p.ink, 'start'),
  ];
}

/** Forklaringen: de typer der vises, med en farveprøve og etiketten. */
function legendSvg(box: NodeLayout, d: LegendData, theme: Theme): string[] {
  const c = UML_THEME[theme];
  const out = [
    `<rect x="${round2(box.x)}" y="${round2(box.y)}" width="${round2(box.width)}" height="${round2(box.height)}" rx="10" fill="${c.surface}" stroke="${c.border}" stroke-width="1"/>`,
    text(t('legend.title'), box.x + 12, box.y + 16, 12, 700, c.ink, 'start'),
  ];
  d.items.forEach((item, i) => {
    const y = box.y + 40 + i * 24;
    const paint = paintFor(
      {
        kind: item.kind,
        external: item.external,
        shape: 'box',
        icon: null,
        name: [],
        meta: [],
        note: [],
        color: null,
      },
      theme,
    );
    out.push(
      `<rect x="${round2(box.x + 12)}" y="${round2(y - 7)}" width="14" height="14" rx="3" fill="${paint.fill}" stroke="${paint.line}"/>`,
    );
    out.push(text(item.label, box.x + 34, y, 12, 400, c.ink, 'start'));
  });
  if (d.derived) {
    const y = box.y + 40 + d.items.length * 24;
    out.push(
      `<path d="M ${round2(box.x + 10)} ${round2(y)} h 20" fill="none" stroke="${c.line}" stroke-width="1.4" stroke-dasharray="6 4"/>`,
      text(t('legend.derived'), box.x + 34, y, 12, 400, c.ink, 'start'),
    );
  }
  return out;
}

export function renderC4Svg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = options.theme;
  const { open, close } = svgOpen(layout.bounds, theme, options.padding ?? 48);
  const out = [open];
  const ordered = [...layout.nodes.values()].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  for (const node of ordered) {
    const d = c4NodeData(node);
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    if (d.kind === 'boundary') out.push(...boundarySvg(node, d, theme));
    else if (d.kind === 'legend') out.push(...legendSvg(node, d, theme));
    else out.push(...boxSvg(node, d, theme, options.icons));
    out.push('</g>');
  }
  for (const edge of layout.edges.values()) out.push(relationSvg(relationData(edge), theme));
  out.push(relationTextLayer(layout.edges, relationData, theme), close);
  return out.join('\n');
}
