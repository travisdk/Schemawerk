// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, LayoutResult, SvgRenderOptions } from '@schemawerk/core';
import { parseIconId, PLACEHOLDER_MARKUP } from '@schemawerk/icons';
import {
  escapeXml,
  relationSvg,
  relationTextLayer,
  round2,
  svgOpen,
  UML_THEME,
} from '@schemawerk/uml-common';
import { colorOf, colorPaint } from './colors';
import { archNodeData, relationData, type ZoneNodeData } from './layout';
import { COMPONENT_STYLE, type ComponentNodeData } from './measure';
import { ZONE_STYLE } from './zones';

type Theme = SvgRenderOptions['theme'];
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const rect = (b: Box, rx: number, attrs: string) =>
  `<rect x="${round2(b.x)}" y="${round2(b.y)}" width="${round2(b.width)}" height="${round2(b.height)}" rx="${rx}" ${attrs}/>`;

const text = (value: string, x: number, y: number, size: number, weight: number, fill: string) =>
  `<text x="${round2(x)}" y="${round2(y)}" font-size="${size}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" fill="${fill}">${escapeXml(value)}</text>`;

function paintOf(color: string | null, theme: Theme, fallback: { line: string; fill: string }) {
  const id = colorOf(color);
  return id ? colorPaint(id, theme) : fallback;
}

/** Ikonet som vektorer i et indlejret <svg>; ukendte ikoner bliver det neutrale tegn. */
function iconSvg(
  ref: string,
  at: { x: number; y: number },
  color: string,
  icons: SvgRenderOptions['icons'],
): string {
  const id = parseIconId(ref);
  const markup = (id?.set === 'lucide' && icons?.get(id.name)) || PLACEHOLDER_MARKUP;
  const size = COMPONENT_STYLE.icon;
  return `<svg x="${round2(at.x)}" y="${round2(at.y)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`;
}

function zoneSvg(box: Box, d: ZoneNodeData, theme: Theme): string[] {
  const c = UML_THEME[theme];
  const p = paintOf(d.color, theme, { line: c.border, fill: c.surface });
  return [
    rect(box, 14, `fill="${p.fill}" fill-opacity="0.55" stroke="${p.line}" stroke-width="1.4"`),
    `<text x="${round2(box.x + 14)}" y="${round2(box.y + ZONE_STYLE.title / 2)}" font-size="${ZONE_STYLE.font.size}" font-weight="${ZONE_STYLE.font.weight}" dominant-baseline="central" fill="${c.ink}">${escapeXml(d.title)}</text>`,
  ];
}

function componentSvg(
  box: Box,
  d: ComponentNodeData,
  theme: Theme,
  icons: SvgRenderOptions['icons'],
): string[] {
  const c = UML_THEME[theme];
  const p = paintOf(d.color, theme, { line: c.border, fill: c.surface });
  if (d.kind === 'junction')
    return [
      `<circle cx="${round2(box.x + box.width / 2)}" cy="${round2(box.y + box.height / 2)}" r="${round2(box.width / 2)}" fill="${c.line}"/>`,
    ];
  const s = COMPONENT_STYLE;
  const content =
    (d.icon ? s.icon + s.iconGap : 0) +
    d.name.length * s.nameLine +
    (d.note.length ? s.noteGap + d.note.length * s.noteLine : 0);
  let y = box.y + (box.height - content) / 2;
  const cx = box.x + box.width / 2;
  const out = [
    rect(
      box,
      d.kind === 'person' ? 28 : 10,
      `fill="${p.fill}" stroke="${p.line}" stroke-width="1.5"`,
    ),
  ];
  if (d.icon) {
    out.push(iconSvg(d.icon, { x: cx - s.icon / 2, y }, c.ink, icons));
    y += s.icon + s.iconGap;
  }
  d.name.forEach((l, i) =>
    out.push(text(l, cx, y + s.nameLine * (i + 0.5), s.name.size, s.name.weight, c.ink)),
  );
  y += d.name.length * s.nameLine + s.noteGap;
  d.note.forEach((l, i) =>
    out.push(text(l, cx, y + s.noteLine * (i + 0.5), s.note.size, s.note.weight, c.ink)),
  );
  return out;
}

export function renderArchitectureSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = options.theme;
  const { open, close } = svgOpen(layout.bounds, theme, options.padding ?? 48);
  const out = [open];
  const ordered = [...layout.nodes.values()].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  for (const node of ordered) {
    const d = archNodeData(node);
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    out.push(
      ...(d.kind === 'zone'
        ? zoneSvg(node, d, theme)
        : componentSvg(node, d, theme, options.icons)),
    );
    out.push('</g>');
  }
  for (const edge of layout.edges.values()) out.push(relationSvg(relationData(edge), theme));
  out.push(relationTextLayer(layout.edges, relationData, theme), close);
  return out.join('\n');
}
