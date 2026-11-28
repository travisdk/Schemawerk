import type { DiagramDocument, LayoutResult, SvgRenderOptions } from '@diagrammix/core';
import { DASH, escapeXml, relationSvg, round2, svgOpen, UML_THEME } from '@diagrammix/uml-common';
import { messageGeometry, participantData, SEQ_STYLE } from './layout';

/** Stregfigur for en aktør med hovedets top i (cx, top). Bruges af SVG og React. */
export function sequenceActorPath(cx: number, top: number): string {
  const h = SEQ_STYLE.actorFigure;
  const w = 32;
  const r = round2;
  return [
    `M ${r(cx)} ${r(top + 16)} V ${r(top + h * 0.62)}`,
    `M ${r(cx - w / 2)} ${r(top + h * 0.36)} H ${r(cx + w / 2)}`,
    `M ${r(cx - w / 2 + 3)} ${r(top + h)} L ${r(cx)} ${r(top + h * 0.62)} L ${r(cx + w / 2 - 3)} ${r(top + h)}`,
  ].join(' ');
}

export function renderSequenceSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = options.theme;
  const c = UML_THEME[theme];
  const { open, close } = svgOpen(layout.bounds, theme, options.padding ?? 48);
  const out = [open];
  const r = round2;
  for (const node of layout.nodes.values()) {
    const d = participantData(node);
    const cx = node.x + node.width / 2;
    const headerBottom = node.y + d.headerHeight;
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    out.push(
      `<line x1="${r(cx)}" y1="${r(headerBottom)}" x2="${r(cx)}" y2="${r(node.y + node.height)}" stroke="${c.muted}" stroke-width="1.2" stroke-dasharray="${DASH}"/>`,
    );
    if (d.kind === 'actor') {
      out.push(
        `<circle cx="${r(cx)}" cy="${r(node.y + 8)}" r="8" fill="${c.surface}" stroke="${c.line}" stroke-width="1.6"/>`,
        `<path d="${sequenceActorPath(cx, node.y)}" fill="none" stroke="${c.line}" stroke-width="1.6" stroke-linecap="round"/>`,
      );
      const top = node.y + SEQ_STYLE.actorFigure + SEQ_STYLE.actorGap;
      d.lines.forEach((l, i) =>
        out.push(
          `<text x="${r(cx)}" y="${r(top + SEQ_STYLE.line * (i + 0.5))}" font-size="${SEQ_STYLE.actorFont.size}" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(l)}</text>`,
        ),
      );
    } else {
      out.push(
        `<rect x="${r(node.x)}" y="${r(node.y)}" width="${r(node.width)}" height="${r(d.headerHeight)}" rx="4" fill="${c.header}" stroke="${c.line}" stroke-width="1.4"/>`,
      );
      const top = node.y + d.headerHeight / 2 - (d.lines.length * SEQ_STYLE.line) / 2;
      d.lines.forEach((l, i) =>
        out.push(
          `<text x="${r(cx)}" y="${r(top + SEQ_STYLE.line * (i + 0.5))}" font-size="${SEQ_STYLE.participantFont.size}" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(l)}</text>`,
        ),
      );
    }
    out.push('</g>');
  }
  for (const edge of layout.edges.values()) out.push(relationSvg(messageGeometry(edge), theme));
  out.push(close);
  return out.join('\n');
}
