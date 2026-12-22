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
import { FRAME, type FrameData, type PortData } from './boundary';
import { elementData, flowData } from './layout';
import { DFD_STYLE } from './measure';
import { elementShape } from './shapes';

type Theme = (typeof UML_THEME)[keyof typeof UML_THEME];

function text(value: string, x: number, y: number, size: number, weight: number, fill: string) {
  return `<text x="${round2(x)}" y="${round2(y)}" font-size="${size}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" fill="${fill}">${escapeXml(value)}</text>`;
}

function rect(n: NodeLayout, attrs: string) {
  return `<rect x="${round2(n.x)}" y="${round2(n.y)}" width="${round2(n.width)}" height="${round2(n.height)}" rx="8" ${attrs}/>`;
}

function frameSvg(node: NodeLayout, c: Theme): string {
  const d = node.data as unknown as FrameData;
  return (
    rect(node, `fill="none" stroke="${c.border}" stroke-width="1.4" stroke-dasharray="8 5"`) +
    text(d.title, node.x + node.width / 2, node.y + FRAME.header / 2, 13, 700, c.muted)
  );
}

function portSvg(node: NodeLayout, c: Theme): string {
  const d = node.data as unknown as PortData;
  const x = node.x + node.width / 2;
  return (
    rect(node, `fill="${c.tint}" stroke="${c.border}" stroke-width="1.2"`) +
    text(d.name, x, node.y + 15, 12, 600, c.ink) +
    text(d.other, x, node.y + 31, 11, 400, c.muted)
  );
}

function elementSvg(node: NodeLayout, c: Theme): string {
  const shape = elementShape(elementData(node), node.width, node.height);
  const texts = shape.texts.map((t) =>
    t.number
      ? text(t.text, t.x, t.y, DFD_STYLE.number.size, DFD_STYLE.number.weight, c.muted)
      : text(t.text, t.x, t.y, DFD_STYLE.name.size, DFD_STYLE.name.weight, c.ink),
  );
  return [
    `<g data-node="${escapeXml(node.id)}" transform="translate(${round2(node.x)} ${round2(node.y)})">`,
    `<path d="${shape.fill}" fill="${c.surface}"/>`,
    `<path d="${shape.stroke}" fill="none" stroke="${c.line}" stroke-width="1.4"/>`,
    shape.mark
      ? `<path data-copy-mark="" d="${shape.mark}" fill="none" stroke="${c.line}" stroke-width="1.4"/>`
      : '',
    ...texts,
    '</g>',
  ].join('');
}

function nodeSvg(node: NodeLayout, c: Theme): string {
  const kind = node.data.kind;
  return kind === 'frame'
    ? frameSvg(node, c)
    : kind === 'port'
      ? portSvg(node, c)
      : elementSvg(node, c);
}

/** Det viste niveau som selvstændig SVG (advarslerne hører til lærredet og kommer ikke med). */
export function renderDfdSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const c = UML_THEME[options.theme];
  const { open, close } = svgOpen(layout.bounds, options.theme, options.padding ?? 48);
  return [
    open,
    ...[...layout.nodes.values()].map((n) => nodeSvg(n, c)),
    ...[...layout.edges.values()].map((e) => relationSvg(flowData(e), options.theme)),
    relationTextLayer(layout.edges, flowData, options.theme),
    close,
  ].join('\n');
}
