// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Egenskaberne i sidepanelet for et element, en grænse eller en relation. En afledt relation viser, hvor
// den kommer fra, og kan ikke redigeres.
import {
  setNodeData,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type EditorContext,
  type PanelField,
} from '@schemawerk/core';
import {
  cleanLines,
  colorField,
  directionFields,
  iconField,
  nameField,
  panelText,
  textField,
} from '@schemawerk/diagram-common';
import { COLOR_CHOICES } from './colors';
import {
  changeKind,
  setElementColor,
  setElementExternal,
  setElementIcon,
  setElementShape,
  setLinkText,
} from './commands';
import { CONNECTION_KINDS, CONTAINER, COMPONENT, SHAPES, type Shape } from './constants';
import { isDerivedId } from './derived';
import { derivedSources } from './derived-sources';
import { t } from './messages';
import { descriptionOf, iconOf, isBoundary, isElement, isExternal, shapeOf, techOf } from './model';
import { descriptionPart, textOf } from './text';

/** Kilderne til en afledt relation, hver med et link til niveauet, hvor den ligger. */
function derivedFields(ctx: EditorContext, id: string): PanelField[] {
  return [
    {
      kind: 'links',
      id: 'derived',
      text: t('derived.title'),
      items: derivedSources(ctx.doc, ctx.scope ?? null, id).map((source) => ({
        id: source.id,
        text: source.text,
        link: t('derived.open', { level: source.level }),
        effect: { scope: source.scope, select: source.id },
      })),
    },
  ];
}

function relationFields(edge: DiagramEdge): PanelField[] {
  const { id } = edge;
  /** Skriver beskrivelse og teknologi; den del, der ikke ændres, læses fra dokumentet. */
  const write = (doc: DiagramDocument, change: { label?: string; technology?: string }) => {
    const current = doc.edges.find((e) => e.id === id);
    if (!current) return null;
    const parts = { label: descriptionPart(current), technology: textOf(current, 'technology') };
    return setLinkText(doc, id, JSON.stringify({ ...parts, ...change }));
  };
  return [
    textField('description', panelText('panel.description'), descriptionPart(edge), (doc, label) =>
      write(doc, { label }),
    ),
    textField(
      'technology',
      panelText('panel.technology'),
      textOf(edge, 'technology'),
      (doc, value) => write(doc, { technology: value }),
    ),
    ...directionFields(edge, CONNECTION_KINDS, changeKind),
  ];
}

/** Et tekstfelt i elementets data; et tomt felt fjerner værdien. */
const dataField = (
  node: DiagramNode,
  id: 'tech' | 'description',
  label: string,
  value: string,
): PanelField =>
  textField(
    id,
    label,
    value,
    (doc, text) => {
      const next = cleanLines(text);
      const current = doc.nodes.find((n) => n.id === node.id);
      if (!current || next === textOf(current, id)) return null;
      return setNodeData(node.id, id, next || undefined, t('command.editElement'));
    },
    id === 'description',
  );

/** Teknologien hører til containere og komponenter (og vises, hvis et andet element har en). */
const hasTechnology = (node: DiagramNode) =>
  node.type === CONTAINER || node.type === COMPONENT || techOf(node) !== '';

const shapeField = (node: DiagramNode): PanelField => ({
  kind: 'select',
  id: 'shape',
  label: t('action.shape'),
  value: shapeOf(node),
  options: SHAPES.map((shape) => ({ value: shape, label: t(`shape.${shape}`) })),
  write: (doc, value) => setElementShape(doc, node.id, value as Shape),
});

function elementFields(node: DiagramNode): PanelField[] {
  const { id } = node;
  return [
    nameField(node),
    ...(hasTechnology(node)
      ? [dataField(node, 'tech', panelText('panel.technology'), techOf(node))]
      : []),
    dataField(node, 'description', panelText('panel.description'), descriptionOf(node)),
    ...(node.type === CONTAINER ? [shapeField(node)] : []),
    {
      kind: 'checkbox',
      id: 'external',
      label: t('action.external'),
      value: isExternal(node),
      write: (doc, value) => setElementExternal(doc, id, value),
    },
    iconField(iconOf(node), (doc, ref) => setElementIcon(doc, id, ref)),
    colorField(COLOR_CHOICES, node.data.color, (doc, value) => setElementColor(doc, id, value)),
  ];
}

export function c4FieldsOf(ctx: EditorContext, id: string): PanelField[] {
  if (isDerivedId(id)) return derivedFields(ctx, id);
  const node = ctx.doc.nodes.find((n) => n.id === id);
  if (isBoundary(node) && node) return [nameField(node)];
  if (isElement(node) && node) return elementFields(node);
  const edge = ctx.doc.edges.find((e) => e.id === id);
  return edge ? relationFields(edge) : [];
}
