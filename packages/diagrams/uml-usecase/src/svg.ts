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
import {
  ACTOR_STYLE,
  actorWidth,
  relationData,
  SYSTEM_STYLE,
  USECASE_STYLE,
  useCaseNodeData,
} from './layout';

/** Hovedets radius ved en given figurhøjde. */
export const actorHead = (height: number) => (8 * height) / ACTOR_STYLE.figureHeight;

/** Stregfiguren for en aktør, centreret over (cx, top). Bruges af både SVG og React. */
export function actorFigurePath(cx: number, top: number, h: number): string {
  const w = actorWidth(h);
  const head = actorHead(h);
  const neck = top + head * 2;
  const hips = top + h * 0.62;
  return [
    `M ${round2(cx)} ${round2(neck)} V ${round2(hips)}`,
    `M ${round2(cx - w / 2)} ${round2(top + h * 0.36)} H ${round2(cx + w / 2)}`,
    `M ${round2(cx - w / 2 + 3)} ${round2(top + h)} L ${round2(cx)} ${round2(hips)} L ${round2(cx + w / 2 - 3)} ${round2(top + h)}`,
  ].join(' ');
}

export function renderUseCaseSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = options.theme;
  const c = UML_THEME[theme];
  const { open, close } = svgOpen(layout.bounds, theme, options.padding ?? 48);
  const out = [open];
  const text = (value: string, x: number, y: number, size: number, weight = 400) =>
    `<text x="${round2(x)}" y="${round2(y)}" font-size="${size}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(value)}</text>`;

  const ordered = [...layout.nodes.values()].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  for (const node of ordered) {
    const d = useCaseNodeData(node);
    const { x, y, width, height } = node;
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    if (d.kind === 'system') {
      out.push(
        `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(width)}" height="${round2(height)}" rx="12" fill="${c.surface}" fill-opacity="0.6" stroke="${c.border}" stroke-width="1.2"/>`,
        text(d.title, x + width / 2, y + SYSTEM_STYLE.title / 2 + 4, SYSTEM_STYLE.font.size, 700),
      );
    } else if (d.kind === 'usecase') {
      out.push(
        `<ellipse cx="${round2(x + width / 2)}" cy="${round2(y + height / 2)}" rx="${round2(width / 2)}" ry="${round2(height / 2)}" fill="${c.tint}" stroke="${c.border}" stroke-width="1.2"/>`,
      );
      const top = y + height / 2 - (d.lines.length * USECASE_STYLE.line) / 2;
      d.lines.forEach((l, i) =>
        out.push(
          text(l, x + width / 2, top + USECASE_STYLE.line * (i + 0.5), USECASE_STYLE.font.size),
        ),
      );
    } else {
      const cx = x + width / 2;
      out.push(
        `<circle cx="${round2(cx)}" cy="${round2(y + actorHead(d.figure))}" r="${round2(actorHead(d.figure))}" fill="${c.surface}" stroke="${c.line}" stroke-width="1.6"/>`,
        `<path d="${actorFigurePath(cx, y, d.figure)}" fill="none" stroke="${c.line}" stroke-width="1.6" stroke-linecap="round"/>`,
      );
      const top = y + d.figure + ACTOR_STYLE.gap;
      d.lines.forEach((l, i) =>
        out.push(
          text(
            l,
            cx,
            top + ACTOR_STYLE.line * (i + 0.5),
            ACTOR_STYLE.font.size,
            ACTOR_STYLE.font.weight,
          ),
        ),
      );
    }
    out.push('</g>');
  }
  for (const edge of layout.edges.values()) out.push(relationSvg(relationData(edge), theme));
  out.push(relationTextLayer(layout.edges, relationData, theme), close);
  return out.join('\n');
}
