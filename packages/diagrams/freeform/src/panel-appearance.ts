// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Udseendet for de markerede elementer og linjer; ændringer gælder dem alle på én gang. Værdierne vises
// fra det første markerede element.
import {
  composite,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type EditorContext,
  type PanelField,
  type ToggleItem,
} from '@schemawerk/core';
import {
  appearanceOf,
  clearAppearanceKey,
  recentColors,
  setAppearance,
  type Appearance,
} from './appearance';
import { COLOR_CHOICES } from './colors';
import { setLineData } from './commands';
import { ALIGNS, DASHES, END_KINDS, LINE_KINDS, VALIGNS } from './constants';
import { t, type MessageKey } from './messages';
import { endOf, isIcon, isShape, lineKindOf, paintOf } from './model';

type Item = DiagramNode | DiagramEdge;
const isEdge = (item: Item): item is DiagramEdge => 'source' in item;
const ALIGN_GLYPH = { left: '⇤', center: '↔', right: '⇥' } as const;
const VALIGN_GLYPH = { top: '⤒', middle: '↕', bottom: '⤓' } as const;

interface Styled {
  readonly doc: DiagramDocument;
  readonly ids: readonly string[];
  /** Det første markerede elements udseende. */
  readonly a: Appearance;
  readonly lines: readonly DiagramEdge[];
  /** Der er mindst én figur (fyld og justering). */
  readonly frame: boolean;
}

const set = (s: Styled, patch: Appearance) => (doc: DiagramDocument) =>
  setAppearance(doc, s.ids, patch);

function colorField(s: Styled, key: 'fill' | 'stroke', label: string): PanelField {
  return {
    kind: 'color',
    id: key,
    label,
    value: (s.a[key] as string | undefined) ?? null,
    choices: COLOR_CHOICES,
    custom: { clean: paintOf, recent: recentColors(s.doc) },
    write: (doc, color) =>
      color ? setAppearance(doc, s.ids, { [key]: color }) : clearAppearanceKey(doc, s.ids, key),
  };
}

function numberField(
  s: Styled,
  key: 'strokeWidth' | 'fontSize' | 'opacity',
  label: string,
  range: { min: number; max: number; step?: number; fallback: number; kind?: 'range' },
): PanelField {
  const { fallback, kind = 'number', ...limits } = range;
  const value = s.a[key];
  return {
    kind,
    id: key,
    label,
    ...limits,
    value: typeof value === 'number' ? value : fallback,
    write: (doc, next) => setAppearance(doc, s.ids, { [key]: next }),
  };
}

const options = (values: readonly string[], name: string) =>
  values.map((value) => ({ value, label: t(`${name}.${value}` as MessageKey) }));

const dashField = (s: Styled): PanelField => ({
  kind: 'select',
  id: 'dash',
  label: t('panel.dash'),
  value: (s.a.dash as string) ?? 'solid',
  options: options(DASHES, 'dash'),
  write: (doc, dash) => setAppearance(doc, s.ids, { dash }),
});

/** Tekstens placering i figuren. */
const alignToggles = (s: Styled): ToggleItem[] => [
  ...ALIGNS.map((x) => ({
    id: x,
    label: t(`align.${x}` as MessageKey),
    glyph: ALIGN_GLYPH[x],
    pressed: (s.a.align ?? 'center') === x,
    write: set(s, { align: x }),
  })),
  ...VALIGNS.map((x) => ({
    id: x,
    label: t(`valign.${x}` as MessageKey),
    glyph: VALIGN_GLYPH[x],
    pressed: (s.a.valign ?? 'middle') === x,
    write: set(s, { valign: x }),
  })),
];

/** Skriften: størrelse, fed, kursiv og (for figurer) justering af teksten. */
const textFields = (s: Styled): PanelField[] => [
  numberField(s, 'fontSize', t('panel.fontSize'), { min: 8, max: 96, fallback: 14 }),
  {
    kind: 'toggles',
    id: 'text',
    label: t('panel.text'),
    items: [
      {
        id: 'bold',
        label: t('panel.bold'),
        glyph: 'B',
        pressed: s.a.bold === true,
        write: set(s, { bold: s.a.bold !== true }),
      },
      {
        id: 'italic',
        label: t('panel.italic'),
        glyph: 'I',
        pressed: s.a.italic === true,
        write: set(s, { italic: s.a.italic !== true }),
      },
      ...(s.frame ? alignToggles(s) : []),
    ],
  },
];

/** Linjens form og enderne (pilespidser); gælder alle markerede linjer. */
function lineFields(s: Styled): PanelField[] {
  const first = s.lines[0] as DiagramEdge;
  const select = (
    key: string,
    label: string,
    value: string,
    values: readonly string[],
    name: string,
  ): PanelField => ({
    kind: 'select',
    id: key,
    label,
    value,
    options: options(values, name),
    write: (doc, next) => {
      const commands = s.lines.flatMap((l) => setLineData(doc, l.id, key, next) ?? []);
      return commands.length ? composite(t('command.setLine'), commands) : null;
    },
  });
  return [
    { kind: 'heading', id: 'line', text: t('panel.line') },
    select('kind', t('panel.kind'), lineKindOf(first), LINE_KINDS, 'line'),
    select('sourceEnd', t('panel.startEnd'), endOf(first, 'source'), END_KINDS, 'end'),
    select('targetEnd', t('panel.endEnd'), endOf(first, 'target'), END_KINDS, 'end'),
  ];
}

export function appearanceFields(ctx: EditorContext, ids: readonly string[]): PanelField[] {
  const { doc } = ctx;
  const items: Item[] = ids.flatMap(
    (id) => doc.nodes.find((n) => n.id === id) ?? doc.edges.find((e) => e.id === id) ?? [],
  );
  const first = items[0];
  if (!first) return [];
  const lines = items.filter(isEdge);
  const frame = items.some((i) => !isEdge(i) && isShape(i));
  const s: Styled = { doc, ids, a: appearanceOf(first), lines, frame };
  const textual = frame || lines.length > 0;
  return [
    ...(frame ? [colorField(s, 'fill', t('panel.fill'))] : []),
    colorField(s, 'stroke', t('panel.stroke')),
    numberField(s, 'strokeWidth', t('panel.width'), {
      min: 0.5,
      max: 12,
      step: 0.5,
      fallback: 1.4,
    }),
    ...(textual ? [dashField(s), ...textFields(s)] : []),
    numberField(s, 'opacity', t('panel.opacity'), {
      kind: 'range',
      min: 0.1,
      max: 1,
      step: 0.05,
      fallback: 1,
    }),
    ...(lines.length > 0 ? lineFields(s) : []),
    ...(items.some((i) => !isEdge(i) && isIcon(i))
      ? [{ kind: 'hint' as const, id: 'icon-hint', text: t('panel.iconHint') }]
      : []),
  ];
}
