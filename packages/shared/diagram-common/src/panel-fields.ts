// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Felterne i sidepanelet, som flere diagramtyper har: tekst, farve, ikon og forbindelsens retning.
import {
  reverseEdge,
  setNodeText,
  type ColorChoice,
  type Command,
  type ConnectionKind,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type EditorContext,
  type PanelField,
  type Point,
} from '@schemawerk/core';
import { placementPoint } from './type-kit';
import { t } from './messages';
import { colorOf, type ColorId } from './palette';

/** De fælles feltnavne («Navn», «Tekst», «Retning»). */
export const panelText = (
  key: 'panel.name' | 'panel.text' | 'panel.direction' | 'panel.description' | 'panel.technology',
) => t(key);

type Write<V> = (doc: DiagramDocument, value: V) => Command | null;

export const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

/** Linjer uden tomme linjer og mellemrum i enderne. */
export const cleanLines = (value: string) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');

export const textField = (
  id: string,
  label: string,
  value: string,
  write: Write<string>,
  multiline = false,
): PanelField => ({ kind: multiline ? 'multiline' : 'text', id, label, value, write });

/** Navnet på én linje; et tomt navn gemmes ikke. */
export const nameField = (node: DiagramNode): PanelField =>
  textField('name', t('panel.name'), node.text, (doc, value) => {
    const name = oneLine(value);
    const current = doc.nodes.find((n) => n.id === node.id)?.text;
    return name && name !== current ? setNodeText(node.id, name) : null;
  });

/** Det fælles farvesæt; null er standardfarven. */
export const colorField = (
  choices: readonly ColorChoice[],
  current: unknown,
  write: Write<ColorId | null>,
): PanelField => ({
  kind: 'color',
  id: 'color',
  label: t('panel.colour'),
  choices,
  value: colorOf(current),
  write: (doc, value) => write(doc, colorOf(value)),
});

export const iconField = (current: string | null, write: Write<string | null>): PanelField => ({
  kind: 'icon',
  id: 'icon',
  label: t('panel.icon'),
  value: current,
  write,
});

/** Forbindelsens slags (pilene) og en knap, der vender den. */
export function directionFields(
  edge: DiagramEdge,
  kinds: readonly ConnectionKind[],
  change: (doc: DiagramDocument, id: string, kind: string) => Command | null,
): PanelField[] {
  return [
    {
      kind: 'select',
      id: 'direction',
      label: t('panel.direction'),
      value: edge.type,
      options: kinds.map((k) => ({ value: k.id, label: k.label })),
      write: (doc, kind) => change(doc, edge.id, kind),
    },
    {
      kind: 'toggles',
      id: 'reverse',
      label: t('panel.reverse'),
      items: [
        {
          id: 'reverse',
          label: t('panel.reverse'),
          glyph: '⇄',
          write: (doc) => reverseEdge(doc, edge.id, t('panel.reverse')),
        },
      ],
    },
  ];
}

/**
 * Øverste venstre hjørne for et element fra paletten: midten i det punkt, det blev sluppet i, ellers
 * midt i udsnittet.
 */
export function paletteSpot(
  ctx: EditorContext,
  size: { readonly width: number; readonly height: number },
  at?: Point,
): Point {
  return at ? { x: at.x - size.width / 2, y: at.y - size.height / 2 } : placementPoint(ctx, size);
}
