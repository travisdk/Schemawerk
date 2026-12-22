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
import { relationData, STATE_STYLE, stateNodeData } from './layout';

export function renderStateSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = options.theme;
  const c = UML_THEME[theme];
  const { open, close } = svgOpen(layout.bounds, theme, options.padding ?? 48);
  const out = [open];
  for (const node of layout.nodes.values()) {
    const d = stateNodeData(node);
    const { x, y, width: w, height: h } = node;
    const cx = x + w / 2;
    const cy = y + h / 2;
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    if (d.kind === 'initial') {
      out.push(
        `<circle cx="${round2(cx)}" cy="${round2(cy)}" r="${round2(w / 2)}" fill="${c.line}"/>`,
      );
    } else if (d.kind === 'final') {
      out.push(
        `<circle cx="${round2(cx)}" cy="${round2(cy)}" r="${round2(w / 2 - 0.7)}" fill="${c.surface}" stroke="${c.line}" stroke-width="1.4"/>`,
        `<circle cx="${round2(cx)}" cy="${round2(cy)}" r="${round2(w / 2 - 5)}" fill="${c.line}"/>`,
      );
    } else if (d.kind === 'choice') {
      out.push(
        `<path d="M ${round2(cx)} ${round2(y)} L ${round2(x + w)} ${round2(cy)} L ${round2(cx)} ${round2(y + h)} L ${round2(x)} ${round2(cy)} Z" fill="${c.tint}" stroke="${c.border}" stroke-width="1.2"/>`,
      );
    } else {
      // En sammensat tilstand: hovedet øverst, en skillelinje, og indholdet tegnes ovenpå.
      const header = d.header;
      out.push(
        `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(w)}" height="${round2(h)}" rx="${STATE_STYLE.radius}" fill="${header === undefined ? c.surface : c.tint}" stroke="${c.border}" stroke-width="1.2"/>`,
      );
      if (header !== undefined) {
        out.push(
          `<line x1="${round2(x)}" y1="${round2(y + header)}" x2="${round2(x + w)}" y2="${round2(y + header)}" stroke="${c.divider}" stroke-width="1"/>`,
        );
      }
      const nameY =
        d.activities.length > 0
          ? y + STATE_STYLE.paddingY + STATE_STYLE.nameLine / 2
          : header !== undefined
            ? y + header / 2
            : cy;
      out.push(
        `<text x="${round2(cx)}" y="${round2(nameY)}" font-size="${STATE_STYLE.name.size}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(d.name)}</text>`,
      );
      if (d.activities.length > 0) {
        const lineY = y + STATE_STYLE.paddingY + STATE_STYLE.nameLine + 3;
        out.push(
          `<line x1="${round2(x)}" y1="${round2(lineY)}" x2="${round2(x + w)}" y2="${round2(lineY)}" stroke="${c.divider}" stroke-width="1"/>`,
        );
        d.activities.forEach((a, i) => {
          const ay = lineY + 3 + STATE_STYLE.activityLine * (i + 0.5);
          out.push(
            `<text x="${round2(x + STATE_STYLE.paddingX)}" y="${round2(ay)}" font-size="${STATE_STYLE.activity.size}" dominant-baseline="central" fill="${c.ink}">${escapeXml(a)}</text>`,
          );
        });
      }
    }
    out.push('</g>');
  }
  for (const edge of layout.edges.values()) out.push(relationSvg(relationData(edge), theme));
  out.push(relationTextLayer(layout.edges, relationData, theme), close);
  return out.join('\n');
}
