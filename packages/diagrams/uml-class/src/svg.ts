// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, LayoutResult, SvgRenderOptions } from '@schemawerk/core';
import {
  escapeXml,
  relationSvg,
  relationTextLayer,
  round2,
  svgOpen,
  UML_THEME,
} from '@schemawerk/diagram-common';
import { CLASS_STYLE, NOTE_STYLE, relationData, umlNodeData } from './layout';

/** Klassediagrammet som selvstændig SVG. */
export function renderClassDiagramSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = options.theme;
  const c = UML_THEME[theme];
  const { open, close } = svgOpen(layout.bounds, theme, options.padding ?? 48);
  const out = [open];
  const text = (
    value: string,
    x: number,
    y: number,
    attrs: { size: number; weight?: number; anchor?: string; italic?: boolean; fill?: string },
  ) =>
    `<text x="${round2(x)}" y="${round2(y)}" font-size="${attrs.size}" font-weight="${attrs.weight ?? 400}"${attrs.italic ? ' font-style="italic"' : ''} text-anchor="${attrs.anchor ?? 'start'}" dominant-baseline="central" fill="${attrs.fill ?? c.ink}">${escapeXml(value)}</text>`;

  for (const node of layout.nodes.values()) {
    const d = umlNodeData(node);
    const { x, y, width, height } = node;
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    if (d.kind === 'class') {
      const header =
        d.stereotype === 'interface'
          ? c.headerInterface
          : d.stereotype === 'enumeration'
            ? c.headerEnum
            : c.header;
      const r = 8;
      out.push(
        `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(width)}" height="${round2(height)}" rx="${r}" fill="${c.surface}"/>`,
        `<path d="M ${round2(x)} ${round2(y + d.headerHeight)} V ${round2(y + r)} Q ${round2(x)} ${round2(y)} ${round2(x + r)} ${round2(y)} H ${round2(x + width - r)} Q ${round2(x + width)} ${round2(y)} ${round2(x + width)} ${round2(y + r)} V ${round2(y + d.headerHeight)} Z" fill="${header}"/>`,
      );
      let ty = y + CLASS_STYLE.headerPaddingY;
      if (d.stereotypeLabel) {
        out.push(
          text(`«${d.stereotypeLabel}»`, x + width / 2, ty + CLASS_STYLE.stereotypeLine / 2, {
            size: CLASS_STYLE.stereotype.size,
            anchor: 'middle',
            fill: c.muted,
          }),
        );
        ty += CLASS_STYLE.stereotypeLine;
      }
      out.push(
        text(d.name, x + width / 2, ty + CLASS_STYLE.nameLine / 2, {
          size: CLASS_STYLE.name.size,
          weight: CLASS_STYLE.name.weight,
          anchor: 'middle',
          italic: d.italic,
        }),
      );
      const sections = [
        { top: y + d.headerHeight, items: d.attributes },
        { top: y + d.headerHeight + d.attributesHeight, items: d.operations },
      ];
      sections.forEach((section, index) => {
        out.push(
          `<line x1="${round2(x)}" y1="${round2(section.top)}" x2="${round2(x + width)}" y2="${round2(section.top)}" stroke="${index === 0 ? c.border : c.divider}" stroke-width="1"/>`,
        );
        section.items.forEach((item, i) => {
          const iy =
            section.top + CLASS_STYLE.compartmentPaddingY + CLASS_STYLE.memberLine * (i + 0.5);
          out.push(text(item, x + CLASS_STYLE.paddingX, iy, { size: CLASS_STYLE.member.size }));
        });
      });
      out.push(
        `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(width)}" height="${round2(height)}" rx="8" fill="none" stroke="${c.border}" stroke-width="1.2"/>`,
      );
    } else {
      const f = NOTE_STYLE.fold;
      out.push(
        `<path d="M ${round2(x)} ${round2(y)} H ${round2(x + width - f)} L ${round2(x + width)} ${round2(y + f)} V ${round2(y + height)} H ${round2(x)} Z" fill="${c.noteFill}" stroke="${c.noteLine}" stroke-width="1.2"/>`,
        `<path d="M ${round2(x + width - f)} ${round2(y)} V ${round2(y + f)} H ${round2(x + width)}" fill="none" stroke="${c.noteLine}" stroke-width="1.2"/>`,
      );
      d.lines.forEach((line, i) => {
        out.push(
          text(line, x + NOTE_STYLE.padding, y + NOTE_STYLE.padding + NOTE_STYLE.line * (i + 0.5), {
            size: NOTE_STYLE.font.size,
          }),
        );
      });
    }
    out.push('</g>');
  }
  for (const edge of layout.edges.values()) out.push(relationSvg(relationData(edge), theme));
  out.push(relationTextLayer(layout.edges, relationData, theme), close);
  return out.join('\n');
}
