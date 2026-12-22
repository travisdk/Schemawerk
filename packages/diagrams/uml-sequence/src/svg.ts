// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, LayoutResult, SvgRenderOptions, EdgeLayout } from '@schemawerk/core';
import {
  DASH,
  escapeXml,
  relationSvg,
  relationTextLayer,
  round2,
  svgOpen,
  UML_THEME,
} from '@schemawerk/diagram-common';
import { fragmentData, messageGeometry, participantData, refGeometry, SEQ_STYLE } from './layout';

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

/** Radius for cylinderen i en database (sidens bue og den øverste ellipse). */
export const DATABASE_RX = 15;
export const DATABASE_RY = 7;

/** Siden og den nederste bue af en database med toppen i (cx, top); den øverste ellipse tegnes særskilt. */
export function sequenceDatabasePath(cx: number, top: number): string {
  const r = round2;
  const h = SEQ_STYLE.actorFigure;
  const bottom = top + h - DATABASE_RY;
  return `M ${r(cx - DATABASE_RX)} ${r(top + DATABASE_RY)} V ${r(bottom)} A ${DATABASE_RX} ${DATABASE_RY} 0 0 0 ${r(cx + DATABASE_RX)} ${r(bottom)} V ${r(top + DATABASE_RY)}`;
}

/** Figuren over navnet: aktørens hoved og krop, eller databasens cylinder med toppen i `y`. */
function headFigure(
  kind: 'actor' | 'database',
  cx: number,
  y: number,
  c: { readonly surface: string; readonly line: string },
): string[] {
  const stroke = `fill="${c.surface}" stroke="${c.line}" stroke-width="1.6"`;
  if (kind === 'actor')
    return [
      `<circle cx="${round2(cx)}" cy="${round2(y + 8)}" r="8" ${stroke}/>`,
      `<path d="${sequenceActorPath(cx, y)}" fill="none" stroke="${c.line}" stroke-width="1.6" stroke-linecap="round"/>`,
    ];
  return [
    `<path d="${sequenceDatabasePath(cx, y)}" ${stroke}/>`,
    `<ellipse cx="${round2(cx)}" cy="${round2(y + DATABASE_RY)}" rx="${DATABASE_RX}" ry="${DATABASE_RY}" ${stroke}/>`,
  ];
}

/** `ref`-rammer har ingen relationstekster. */
const textGeometry = (edge: EdgeLayout) => (refGeometry(edge) ? undefined : messageGeometry(edge));

/** Fanen med rammens operator: et rektangel med afskåret nederste højre hjørne. */
export function fragmentTabPath(x: number, y: number, width: number): string {
  const h = SEQ_STYLE.tabHeight;
  const r = round2;
  return `M ${r(x)} ${r(y)} H ${r(x + width)} V ${r(y + h - 7)} L ${r(x + width - 7)} ${r(y + h)} H ${r(x)} Z`;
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
  const frames = [...layout.nodes.values()].filter((n) => 'operator' in n.data);
  const participants = [...layout.nodes.values()].filter((n) => !('operator' in n.data));
  for (const node of participants) {
    const d = participantData(node);
    const cx = node.x + node.width / 2;
    const headerBottom = node.y + d.headerHeight;
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    out.push(
      `<line x1="${r(cx)}" y1="${r(headerBottom)}" x2="${r(cx)}" y2="${r(node.y + node.height)}" stroke="${c.muted}" stroke-width="1.2" stroke-dasharray="${DASH}"/>`,
    );
    if (d.kind === 'actor' || d.kind === 'database') {
      out.push(...headFigure(d.kind, cx, node.y, c));
      const top = node.y + SEQ_STYLE.actorFigure + SEQ_STYLE.actorGap;
      d.lines.forEach((l, i) =>
        out.push(
          `<text x="${r(cx)}" y="${r(top + SEQ_STYLE.line * (i + 0.5))}" font-size="${SEQ_STYLE.actorFont.size}" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(l)}</text>`,
        ),
      );
    } else {
      out.push(
        `<rect x="${r(node.x)}" y="${r(node.y)}" width="${r(node.width)}" height="${r(d.headerHeight)}" rx="8" fill="${c.header}" stroke="${c.border}" stroke-width="1.2"/>`,
      );
      const top = node.y + d.headerHeight / 2 - (d.lines.length * SEQ_STYLE.line) / 2;
      d.lines.forEach((l, i) =>
        out.push(
          `<text x="${r(cx)}" y="${r(top + SEQ_STYLE.line * (i + 0.5))}" font-size="${SEQ_STYLE.participantFont.size}" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(l)}</text>`,
        ),
      );
    }
    for (const bar of d.bars) {
      out.push(
        `<rect x="${r(cx + bar.x)}" y="${r(node.y + bar.y)}" width="${SEQ_STYLE.barWidth}" height="${r(bar.height)}" rx="2" fill="${c.header}" stroke="${c.border}" stroke-width="1.2"/>`,
      );
    }
    out.push('</g>');
  }
  const guardSvg = (x: number, y: number, guard: string, named = false) =>
    guard
      ? `<text x="${r(x)}" y="${r(y)}" font-size="${SEQ_STYLE.guardFont.size}" dominant-baseline="central" fill="${c.ink}">${escapeXml(named ? guard : `[${guard}]`)}</text>`
      : '';
  for (const node of frames) {
    const d = fragmentData(node);
    const mid = node.y + SEQ_STYLE.tabHeight / 2;
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    if (d.kind === 'fragment') {
      out.push(
        `<rect x="${r(node.x)}" y="${r(node.y)}" width="${r(node.width)}" height="${r(node.height)}" rx="4" fill="none" stroke="${c.border}" stroke-width="1.2"/>`,
        `<path d="${fragmentTabPath(node.x, node.y, d.tabWidth)}" fill="${c.header}" stroke="${c.border}" stroke-width="1.2"/>`,
        `<text x="${r(node.x + 8)}" y="${r(mid)}" font-size="${SEQ_STYLE.frameFont.size}" font-weight="700" dominant-baseline="central" fill="${c.ink}">${escapeXml(d.operator)}</text>`,
        guardSvg(node.x + d.tabWidth + 8, mid, d.guard, d.named),
      );
    } else {
      out.push(
        `<line x1="${r(node.x)}" y1="${r(node.y)}" x2="${r(node.x + node.width)}" y2="${r(node.y)}" stroke="${c.border}" stroke-width="1.2" stroke-dasharray="${DASH}"/>`,
        guardSvg(node.x + 8, mid, d.guard),
      );
    }
    out.push('</g>');
  }
  for (const edge of layout.edges.values()) {
    const ref = refGeometry(edge);
    if (!ref) {
      out.push(relationSvg(messageGeometry(edge), theme));
      continue;
    }
    // ref-ramme: dækker livslinjerne (udfyldt), fane med «ref» og navnet i midten.
    out.push(
      `<g data-edge="${escapeXml(edge.id)}">`,
      `<rect x="${r(ref.x)}" y="${r(ref.y)}" width="${r(ref.width)}" height="${r(ref.height)}" rx="4" fill="${c.surface}" stroke="${c.border}" stroke-width="1.2"/>`,
      `<path d="${fragmentTabPath(ref.x, ref.y, ref.tabWidth)}" fill="${c.header}" stroke="${c.border}" stroke-width="1.2"/>`,
      `<text x="${r(ref.x + 8)}" y="${r(ref.y + SEQ_STYLE.tabHeight / 2)}" font-size="${SEQ_STYLE.frameFont.size}" font-weight="700" dominant-baseline="central" fill="${c.ink}">ref</text>`,
      `<text x="${r(ref.x + ref.width / 2)}" y="${r(ref.y + ref.height / 2 + 4)}" font-size="${SEQ_STYLE.participantFont.size}" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="${c.ink}">${escapeXml(ref.label)}</text>`,
      '</g>',
    );
  }
  out.push(relationTextLayer(layout.edges, textGeometry, theme), close);
  return out.join('\n');
}
