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
import { ACTION_STYLE, activityNodeData, LANE_STYLE, relationData } from './layout';

export function renderActivitySvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = options.theme;
  const c = UML_THEME[theme];
  const { open, close } = svgOpen(layout.bounds, theme, options.padding ?? 48);
  const out = [open];
  const ordered = [...layout.nodes.values()].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  for (const node of ordered) {
    const d = activityNodeData(node);
    const { x, y, width: w, height: h } = node;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = round2;
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    switch (d.kind) {
      case 'lane':
        out.push(
          `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="10" fill="${c.surface}" fill-opacity="0.5" stroke="${c.border}" stroke-width="1.2"/>`,
          `<line x1="${r(x)}" y1="${r(y + LANE_STYLE.title)}" x2="${r(x + w)}" y2="${r(y + LANE_STYLE.title)}" stroke="${c.divider}" stroke-width="1"/>`,
          `<text x="${r(cx)}" y="${r(y + LANE_STYLE.title / 2)}" font-size="${LANE_STYLE.font.size}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(d.title)}</text>`,
        );
        break;
      case 'action': {
        out.push(
          `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="${ACTION_STYLE.radius}" fill="${c.tint}" stroke="${c.border}" stroke-width="1.2"/>`,
        );
        const top = cy - (d.lines.length * ACTION_STYLE.line) / 2;
        d.lines.forEach((l, i) =>
          out.push(
            `<text x="${r(cx)}" y="${r(top + ACTION_STYLE.line * (i + 0.5))}" font-size="${ACTION_STYLE.font.size}" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(l)}</text>`,
          ),
        );
        break;
      }
      case 'start':
        out.push(`<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(w / 2)}" fill="${c.line}"/>`);
        break;
      case 'end':
        out.push(
          `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(w / 2 - 0.7)}" fill="${c.surface}" stroke="${c.line}" stroke-width="1.4"/>`,
          `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(w / 2 - 5)}" fill="${c.line}"/>`,
        );
        break;
      case 'flow-end': {
        const k = (w / 2) * 0.7;
        out.push(
          `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(w / 2 - 0.7)}" fill="${c.surface}" stroke="${c.line}" stroke-width="1.4"/>`,
          `<path d="M ${r(cx - k)} ${r(cy - k)} L ${r(cx + k)} ${r(cy + k)} M ${r(cx + k)} ${r(cy - k)} L ${r(cx - k)} ${r(cy + k)}" stroke="${c.line}" stroke-width="1.4"/>`,
        );
        break;
      }
      case 'decision':
        out.push(
          `<path d="M ${r(cx)} ${r(y)} L ${r(x + w)} ${r(cy)} L ${r(cx)} ${r(y + h)} L ${r(x)} ${r(cy)} Z" fill="${c.tint}" stroke="${c.border}" stroke-width="1.2"/>`,
        );
        break;
      case 'bar':
        out.push(
          `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="2" fill="${c.line}"/>`,
        );
        break;
    }
    out.push('</g>');
  }
  for (const edge of layout.edges.values()) out.push(relationSvg(relationData(edge), theme));
  out.push(relationTextLayer(layout.edges, relationData, theme), close);
  return out.join('\n');
}
