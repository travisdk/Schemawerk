// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  wrapText,
  type DiagramNode,
  type FontSpec,
  type TextMeasurer,
} from '@schemawerk/core';
import { grown, wrapWidth } from '@schemawerk/diagram-common';
import { CONTAINER, COMPONENT, PERSON, SYSTEM, type Shape } from './constants';
import { descriptionOf, iconOf, isExternal, shapeOf, techOf } from './model';
import { t } from './messages';

export const BOX_STYLE = {
  name: { size: 14, weight: 700 } satisfies FontSpec,
  nameLine: 18,
  meta: { size: 12, weight: 400 } satisfies FontSpec,
  metaLine: 16,
  note: { size: 12, weight: 400 } satisfies FontSpec,
  noteLine: 16,
  noteLines: 3,
  maxTextWidth: 200,
  padding: 14,
  icon: 28,
  iconGap: 8,
  gap: 6,
  minWidth: 200,
  minHeight: 96,
} as const;

export type BoxKind = 'person' | 'system' | 'container' | 'component';

/** Det en C4-boks tegnes ud fra: nodekomponenten og SVG-eksporten bruger den samme. */
export interface BoxData {
  readonly kind: BoxKind;
  readonly external: boolean;
  readonly shape: Shape;
  readonly icon: string | null;
  readonly name: readonly string[];
  /** Typen i firkantede parenteser, fx «[Container: ASP.NET Core]». */
  readonly meta: readonly string[];
  readonly note: readonly string[];
  readonly color: string | null;
}

const KIND_BY_TYPE: Readonly<Record<string, BoxKind>> = {
  [PERSON]: 'person',
  [SYSTEM]: 'system',
  [CONTAINER]: 'container',
  [COMPONENT]: 'component',
};

export const boxKindOf = (node: DiagramNode): BoxKind => KIND_BY_TYPE[node.type] ?? 'component';

/** «[Container: ASP.NET Core]», «[Person]» eller «[Software System, external]». */
export function metaText(node: DiagramNode): string {
  const kind = boxKindOf(node);
  const base = t(`type.${kind}`);
  const tech = kind === 'container' || kind === 'component' ? techOf(node) : '';
  const external = isExternal(node) ? `, ${t('type.external')}` : '';
  return `[${base}${external}${tech ? `: ${tech}` : ''}]`;
}

const widest = (lines: readonly string[], font: FontSpec, measure: TextMeasurer) =>
  Math.max(0, ...lines.map((l) => Math.ceil(measure(l, font))));

/** Beskrivelsens linjer, højst tre; en for lang tekst afkortes med «…». */
function noteLines(value: string, max: number, measure: TextMeasurer): string[] {
  if (!value) return [];
  const { note, noteLines: limit } = BOX_STYLE;
  const lines = value.split('\n').flatMap((part) => wrapText(part, max, note, measure));
  if (lines.length <= limit) return lines;
  let last = lines[limit - 1] ?? '';
  while (last && measure(`${last}…`, note) > max) last = last.slice(0, -1);
  return [...lines.slice(0, limit - 1), `${last}…`];
}

export function measureBox(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; data: BoxData } {
  const s = BOX_STYLE;
  const max = wrapWidth(node, s.maxTextWidth, 2 * s.padding, s.name, measure);
  const name = wrapText(node.text || ' ', max, s.name, measure);
  const meta = wrapText(metaText(node), max, s.meta, measure);
  const note = noteLines(descriptionOf(node), max, measure);
  const icon = iconOf(node);
  const color = typeof node.data.color === 'string' ? node.data.color : null;
  const content =
    (icon ? s.icon + s.iconGap : 0) +
    name.length * s.nameLine +
    meta.length * s.metaLine +
    (note.length ? s.gap + note.length * s.noteLine : 0);
  const size = grown(node, {
    width: Math.max(
      s.minWidth,
      widest(name, s.name, measure) + 2 * s.padding,
      widest(meta, s.meta, measure) + 2 * s.padding,
      widest(note, s.note, measure) + 2 * s.padding,
    ),
    height: Math.max(s.minHeight, content + 2 * s.padding),
  });
  const data: BoxData = {
    kind: boxKindOf(node),
    external: isExternal(node),
    shape: shapeOf(node),
    icon,
    name,
    meta,
    note,
    color,
  };
  return { ...size, data };
}
