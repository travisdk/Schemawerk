// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Sidepanelet: komponent, person og zone på paletten, og egenskaberne for det markerede.
import {
  commonProperties,
  setNodeData,
  type EditorContext,
  type EditorEffect,
  type PaletteItem,
  type PanelField,
  type Point,
  type SidePanelSpec,
} from '@schemawerk/core';
import {
  cleanLines,
  colorField,
  directionFields,
  iconField,
  nameField,
  paletteSpot,
  panelText,
  textField,
} from '@schemawerk/diagram-common';
import { COLOR_CHOICES } from './colors';
import {
  addElement,
  changeKind,
  setElementColor,
  setElementIcon,
  setLinkText,
  zoneAt,
  freeAt,
} from './commands';
import {
  COMPONENT_NODE,
  CONNECTION_KINDS,
  JUNCTION_NODE,
  PERSON_NODE,
  ZONE_NODE,
} from './constants';
import { measureComponent } from './measure';
import { t } from './messages';
import { descriptionOf, iconOf, isZone } from './model';
import { ZONE_STYLE } from './zones';

/** Nyt element i zonen under punktet; uden punkt på en ledig plads midt i udsnittet. */
function addAt(ctx: EditorContext, type: string, at?: Point): EditorEffect {
  const size =
    type === ZONE_NODE
      ? { width: ZONE_STYLE.emptyWidth, height: ZONE_STYLE.emptyHeight }
      : measureComponent({ id: '?', type, text: t('default.component'), data: {} });
  const wanted = paletteSpot(ctx, size, at);
  const added = addElement(ctx.doc, type, {
    at: !at && type === ZONE_NODE ? freeAt(ctx.doc, wanted, size, null) : wanted,
    exact: Boolean(at) || type === ZONE_NODE,
    zone: at ? zoneAt(ctx.doc, at) : null,
  });
  return { command: added.command, select: added.nodeId };
}

const item = (type: string, label: string, icon: string): PaletteItem => ({
  id: type,
  label,
  preview: { kind: 'icon', icon },
  add: (ctx, at) => addAt(ctx, type, at),
});

const linkFields = (ctx: EditorContext, id: string): PanelField[] => {
  const edge = ctx.doc.edges.find((e) => e.id === id);
  if (!edge) return [];
  const label = typeof edge.data.label === 'string' ? edge.data.label : '';
  return [
    textField('text', panelText('panel.text'), label, (doc, value) =>
      setLinkText(doc, id, JSON.stringify({ label: value })),
    ),
    ...directionFields(edge, CONNECTION_KINDS, changeKind),
  ];
};

/** Egenskaberne for ét element eller én forbindelse; et knudepunkt har ingen. */
function fieldsOf(ctx: EditorContext, id: string): PanelField[] {
  const node = ctx.doc.nodes.find((n) => n.id === id);
  if (!node) return linkFields(ctx, id);
  if (node.type === JUNCTION_NODE) return [];
  const color = colorField(COLOR_CHOICES, node.data.color, (doc, value) =>
    setElementColor(doc, id, value),
  );
  if (isZone(node)) return [nameField(node), color];
  return [
    nameField(node),
    textField(
      'description',
      panelText('panel.description'),
      descriptionOf(node),
      (doc, value) => {
        const next = cleanLines(value);
        const current = doc.nodes.find((n) => n.id === id);
        if (!current || next === descriptionOf(current)) return null;
        return setNodeData(id, 'description', next || undefined, t('command.editElement'));
      },
      true,
    ),
    iconField(iconOf(node), (doc, ref) => setElementIcon(doc, id, ref)),
    color,
  ];
}

export const architecturePanel: SidePanelSpec = {
  showLabels: true,
  palette: [
    item(COMPONENT_NODE, t('default.component'), 'lucide:box'),
    item(PERSON_NODE, t('default.person'), 'lucide:user'),
    item(ZONE_NODE, t('default.zone'), 'lucide:square-dashed'),
  ],
  properties: commonProperties(fieldsOf),
};
