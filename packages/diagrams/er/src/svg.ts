// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, LayoutResult, NodeLayout, SvgRenderOptions } from '@schemawerk/core';
import {
  escapeXml,
  relationSvg,
  relationTextLayer,
  round2,
  svgOpen,
  UML_THEME,
} from '@schemawerk/diagram-common';
import { ENTITY_STYLE, entityNodeData, keyBadge, relationData, shownName } from './layout';

type Theme = (typeof UML_THEME)[keyof typeof UML_THEME];

function text(
  value: string,
  x: number,
  y: number,
  attrs: { size: number; weight?: number; anchor?: string; fill: string },
): string {
  return `<text x="${round2(x)}" y="${round2(y)}" font-size="${attrs.size}" font-weight="${attrs.weight ?? 400}" text-anchor="${attrs.anchor ?? 'start'}" dominant-baseline="central" fill="${attrs.fill}">${escapeXml(value)}</text>`;
}

function entitySvg(node: NodeLayout, c: Theme): string[] {
  const d = entityNodeData(node);
  const { x, y, width, height } = node;
  const r = 8;
  const h = ENTITY_STYLE.headerHeight;
  const out = [
    `<g data-node="${escapeXml(node.id)}">`,
    `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(width)}" height="${round2(height)}" rx="${r}" fill="${c.surface}"/>`,
    `<path d="M ${round2(x)} ${round2(y + h)} V ${round2(y + r)} Q ${round2(x)} ${round2(y)} ${round2(x + r)} ${round2(y)} H ${round2(x + width - r)} Q ${round2(x + width)} ${round2(y)} ${round2(x + width)} ${round2(y + r)} V ${round2(y + h)} Z" fill="${c.header}"/>`,
    text(d.name, x + width / 2, y + h / 2, {
      size: ENTITY_STYLE.name.size,
      weight: ENTITY_STYLE.name.weight,
      anchor: 'middle',
      fill: c.ink,
    }),
    `<line x1="${round2(x)}" y1="${round2(y + h)}" x2="${round2(x + width)}" y2="${round2(y + h)}" stroke="${c.border}" stroke-width="1"/>`,
  ];
  d.attributes.forEach((a, i) => {
    const cy = y + h + ENTITY_STYLE.bodyPadding + ENTITY_STYLE.row * (i + 0.5);
    const left = x + ENTITY_STYLE.paddingX;
    const badge = keyBadge(a);
    if (badge)
      out.push(text(badge, left, cy, { size: ENTITY_STYLE.key.size, weight: 700, fill: c.muted }));
    out.push(
      text(shownName(a), left + ENTITY_STYLE.keyColumn, cy, {
        size: ENTITY_STYLE.attribute.size,
        weight: a.pk ? 600 : 400,
        fill: c.ink,
      }),
    );
    if (a.type)
      out.push(
        text(a.type, x + width - ENTITY_STYLE.paddingX, cy, {
          size: ENTITY_STYLE.type.size,
          anchor: 'end',
          fill: c.muted,
        }),
      );
  });
  if (d.indexes.length > 0) {
    const top =
      y +
      h +
      (d.attributes.length > 0
        ? d.attributes.length * ENTITY_STYLE.row + 2 * ENTITY_STYLE.bodyPadding
        : ENTITY_STYLE.emptyBody);
    out.push(
      `<line x1="${round2(x)}" y1="${round2(top)}" x2="${round2(x + width)}" y2="${round2(top)}" stroke="${c.border}" stroke-width="1"/>`,
    );
    d.indexes.forEach((line, i) =>
      out.push(
        text(line, x + ENTITY_STYLE.paddingX, top + 4 + ENTITY_STYLE.indexRow * (i + 0.5), {
          size: ENTITY_STYLE.index.size,
          fill: c.muted,
        }),
      ),
    );
  }
  out.push(
    `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(width)}" height="${round2(height)}" rx="${r}" fill="none" stroke="${c.border}" stroke-width="1.2"/>`,
    '</g>',
  );
  return out;
}

/** ER-diagrammet som selvstændig SVG. */
export function renderErSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const c = UML_THEME[options.theme];
  const { open, close } = svgOpen(layout.bounds, options.theme, options.padding ?? 48);
  const out = [open];
  for (const node of layout.nodes.values()) out.push(...entitySvg(node, c));
  for (const edge of layout.edges.values())
    out.push(relationSvg(relationData(edge), options.theme));
  out.push(relationTextLayer(layout.edges, relationData, options.theme), close);
  return out.join('\n');
}
