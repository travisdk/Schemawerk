// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, LayoutResult, NodeLayout, SvgRenderOptions } from '@schemawerk/core';
import {
  escapeXml,
  relationSvg,
  relationTextLayer,
  round2,
  svgOpen,
  UML_THEME,
} from '@schemawerk/uml-common';
import { shapeSvg, type ShapeId } from '@schemawerk/shapes';
import { SHAPE_STYLE } from './layout';
import { relationOf } from './geometry-data';

const LINE_HEIGHT = SHAPE_STYLE.lineHeight;

/** Teksten i en figur, midt i tekstfeltet, linje for linje. */
function textSvg(node: NodeLayout, color: string): string {
  const lines = (node.data.lines as readonly string[] | undefined) ?? [];
  const area = node.data.textArea as { x: number; y: number; width: number; height: number };
  const cx = node.x + area.x + area.width / 2;
  const top = node.y + area.y + area.height / 2 - ((lines.length - 1) * LINE_HEIGHT) / 2;
  return lines
    .map(
      (line, i) =>
        `<text x="${round2(cx)}" y="${round2(top + i * LINE_HEIGHT)}" font-size="${SHAPE_STYLE.font.size}" font-weight="${SHAPE_STYLE.font.weight}" text-anchor="middle" dominant-baseline="central" fill="${color}">${escapeXml(line)}</text>`,
    )
    .join('');
}

/** Hele diagrammet som SVG: figurer, pile og pilenes tekster. Ikonerne tegnes som vektorer. */
export function renderFlowchartSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = options.theme;
  const c = UML_THEME[theme];
  const { open, close } = svgOpen(layout.bounds, theme, options.padding ?? 48);
  const out = [open];
  for (const node of layout.nodes.values()) {
    const shape = node.data.shape as ShapeId | undefined;
    if (!shape) continue;
    out.push(
      `<g data-node="${escapeXml(node.id)}" transform="translate(${round2(node.x)} ${round2(node.y)})">`,
      shapeSvg(shape, node.width, node.height, {
        fill: shape === 'text' || shape === 'line' ? 'none' : c.surface,
        stroke: c.line,
        strokeWidth: 1.4,
      }),
      textSvg(node, c.ink),
      '</g>',
    );
  }
  for (const edge of layout.edges.values()) out.push(relationSvg(relationOf(edge), theme));
  out.push(relationTextLayer(layout.edges, relationOf, theme), close);
  return out.join('\n');
}
