// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  wrapText,
  type DiagramNode,
  type FontSpec,
  type TextMeasurer,
} from '@schemawerk/core';
import { grown, wrapWidth } from '@schemawerk/diagram-common';
import { JUNCTION_NODE } from './constants';
import { descriptionOf, iconOf } from './model';

export const COMPONENT_STYLE = {
  name: { size: 14, weight: 700 } satisfies FontSpec,
  nameLine: 18,
  note: { size: 12, weight: 400 } satisfies FontSpec,
  noteLine: 16,
  noteLines: 2,
  maxTextWidth: 176,
  padding: 14,
  icon: 32,
  iconGap: 8,
  noteGap: 4,
  minWidth: 144,
  minHeight: 64,
  junction: 16,
} as const;

export interface ComponentNodeData {
  readonly kind: 'component' | 'person' | 'junction';
  readonly icon: string | null;
  readonly name: readonly string[];
  readonly note: readonly string[];
  readonly color: string | null;
}

const widest = (lines: readonly string[], font: FontSpec, measure: TextMeasurer) =>
  Math.max(0, ...lines.map((l) => Math.ceil(measure(l, font))));

/** Beskrivelsens linjer, højst to; en for lang tekst afkortes med «…». */
function noteLines(text: string, max: number, measure: TextMeasurer): string[] {
  if (!text) return [];
  const { note, noteLines: limit } = COMPONENT_STYLE;
  const lines = text.split('\n').flatMap((part) => wrapText(part, max, note, measure));
  if (lines.length <= limit) return lines;
  let last = lines[limit - 1] ?? '';
  while (last && measure(`${last}…`, note) > max) last = last.slice(0, -1);
  return [...lines.slice(0, limit - 1), `${last}…`];
}

export function measureComponent(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; data: ComponentNodeData } {
  const color = typeof node.data.color === 'string' ? node.data.color : null;
  if (node.type === JUNCTION_NODE) {
    const size = COMPONENT_STYLE.junction;
    const data = { kind: 'junction' as const, icon: null, name: [], note: [], color };
    return { width: size, height: size, data };
  }
  const s = COMPONENT_STYLE;
  const max = wrapWidth(node, s.maxTextWidth, 2 * s.padding, s.name, measure);
  const name = wrapText(node.text || ' ', max, s.name, measure);
  const note = noteLines(descriptionOf(node), max, measure);
  const icon = iconOf(node);
  const content =
    (icon ? s.icon + s.iconGap : 0) +
    name.length * s.nameLine +
    (note.length ? s.noteGap + note.length * s.noteLine : 0);
  const size = grown(node, {
    width: Math.max(
      s.minWidth,
      widest(name, s.name, measure) + 2 * s.padding,
      widest(note, s.note, measure) + 2 * s.padding,
    ),
    height: Math.max(s.minHeight, content + 2 * s.padding),
  });
  const kind = node.type === 'arch.person' ? ('person' as const) : ('component' as const);
  return { ...size, data: { kind, icon, name, note, color } };
}
