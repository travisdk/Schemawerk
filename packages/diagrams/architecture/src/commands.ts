// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createId,
  setEdgeData,
  setNodeData,
  setNodeText,
  setEdgeType,
  type Command,
  type DiagramDocument,
  type DiagramNode,
  type JsonObject,
  type Point,
} from '@schemawerk/core';
import {
  addFreeNode,
  connectNodes,
  containerAt,
  deleteElement,
  findFreeSpot,
  occupiedRects,
} from '@schemawerk/diagram-common';
import {
  ARROW,
  COMPONENT_NODE,
  isElement,
  JUNCTION_NODE,
  PERSON_ICON,
  PERSON_NODE,
  RELATIONS,
  ZONE_NODE,
} from './constants';
import { measureComponent } from './measure';
import { t } from './messages';
import { iconOf, isZone, splitText, zoneOf, ancestorsOf } from './model';
import { elementRects, ZONE_STYLE, zoneRects } from './zones';

export interface AddOptions {
  readonly id?: string;
  readonly at: Point;
  /** Præcis placering (ingen søgning efter en ledig plads). */
  readonly exact?: boolean;
  readonly text?: string;
  readonly zone?: string | null;
  readonly description?: string;
  readonly icon?: string | null;
  readonly color?: string;
}

const DEFAULTS: Readonly<Record<string, () => string>> = {
  [COMPONENT_NODE]: () => t('default.component'),
  [PERSON_NODE]: () => t('default.person'),
  [ZONE_NODE]: () => t('default.zone'),
  [JUNCTION_NODE]: () => '',
};

function place(doc: DiagramDocument, node: DiagramNode, options: AddOptions): Point {
  if (options.exact) return options.at;
  return freeAt(doc, options.at, measureComponent(node), options.zone ?? null);
}

/** Den ledige plads nærmest punktet; zonen `zone` (og dem om den) er det tilladt at ligge i. */
export function freeAt(
  doc: DiagramDocument,
  preferred: Point,
  size: { width: number; height: number },
  zone: string | null,
): Point {
  const within = new Set(zone ? [zone, ...ancestorsOf(doc, zone)] : []);
  return findFreeSpot(occupiedRects(elementRects(doc), within), preferred, size);
}

export function addElement(doc: DiagramDocument, type: string, options: AddOptions) {
  const text = options.text ?? DEFAULTS[type]?.() ?? '';
  const icon = options.icon === undefined && type === PERSON_NODE ? PERSON_ICON : options.icon;
  const data: JsonObject = {
    ...(options.zone ? { zone: options.zone } : {}),
    ...(options.description ? { description: options.description } : {}),
    ...(icon ? { icon } : {}),
    ...(options.color ? { color: options.color } : {}),
  };
  const probe: DiagramNode = { id: '?', type, text, data };
  return addFreeNode({
    ...(options.id ? { id: options.id } : { id: createId('n') }),
    type,
    text,
    data,
    position: type === ZONE_NODE ? options.at : place(doc, probe, options),
  });
}

/** Sletter et element. En zone slettes uden sit indhold, som rykker et niveau op. */
export function deleteArchElement(doc: DiagramDocument, id: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!isZone(node) || !node) return deleteElement(doc, id);
  const parent = zoneOf(node) ?? undefined;
  const release = doc.nodes
    .filter((n) => zoneOf(n) === id)
    .map((n) => setNodeData(n.id, 'zone', parent, t('command.deleteZone')));
  const remove = deleteElement(doc, id);
  return remove ? composite(t('command.deleteZone'), [...release, remove]) : null;
}

export function connect(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  kind: string,
  id?: string,
): { command: Command; edgeId: string } | null {
  const element = (nodeId: string) => isElement(doc.nodes.find((n) => n.id === nodeId)?.type ?? '');
  if (!element(sourceId) || !element(targetId)) return null;
  return connectNodes(
    doc,
    {
      ...(id ? { id } : {}),
      type: RELATIONS[kind] ? kind : ARROW,
      source: sourceId,
      target: targetId,
    },
    { allowDuplicate: false },
  );
}

export function changeKind(doc: DiagramDocument, edgeId: string, kind: string): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge || edge.type === kind || !RELATIONS[kind]) return null;
  return setEdgeType(edgeId, kind);
}

/** Teksten fra redigeringsfeltet: navn på første linje, beskrivelse derefter. */
export function editElementText(doc: DiagramDocument, id: string, value: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || node.type === JUNCTION_NODE) return null;
  const { name, description } = splitText(value);
  const commands: Command[] = [];
  if (name && name !== node.text) commands.push(setNodeText(id, name));
  const before = typeof node.data.description === 'string' ? node.data.description : '';
  if (node.type !== ZONE_NODE && value.includes('\n') && description !== before)
    commands.push(
      setNodeData(id, 'description', description || undefined, t('command.editElement')),
    );
  return commands.length > 0 ? composite(t('command.editElement'), commands) : null;
}

/** Teksten på en forbindelse; kommer fra relationsformularen som JSON eller som ren tekst. */
export function setLinkText(doc: DiagramDocument, edgeId: string, text: string): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  let label = text;
  try {
    const parsed = JSON.parse(text) as { label?: unknown };
    if (typeof parsed.label === 'string') label = parsed.label;
  } catch {
    // ren tekst
  }
  const wanted = label.trim();
  const current = typeof edge.data.label === 'string' ? edge.data.label : '';
  return wanted === current
    ? null
    : setEdgeData(edgeId, 'label', wanted || undefined, t('command.editRelation'));
}

export function setElementIcon(
  doc: DiagramDocument,
  id: string,
  ref: string | null,
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || node.type === ZONE_NODE || node.type === JUNCTION_NODE || iconOf(node) === ref)
    return null;
  return setNodeData(id, 'icon', ref ?? undefined, t('command.icon'));
}

export function setElementColor(
  doc: DiagramDocument,
  id: string,
  color: string | null,
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || node.type === JUNCTION_NODE || (node.data.color ?? null) === color) return null;
  return setNodeData(id, 'color', color ?? undefined, t('command.color'));
}

/** Den mindste zone, der indeholder punktet. */
export function zoneAt(doc: DiagramDocument, point: Point): string | null {
  return containerAt({ ...point, width: 0, height: 0 }, zoneRects(doc));
}

/** Plads til et nyt element inde i en zone, under det eksisterende indhold. */
export function insideZone(doc: DiagramDocument, zoneId: string): Point {
  const rect = zoneRects(doc).get(zoneId);
  if (!rect) return { x: 0, y: 0 };
  const zone = doc.nodes.find((n) => n.id === zoneId);
  const empty = !doc.nodes.some((n) => zoneOf(n) === zoneId);
  if (empty && zone)
    return { x: rect.x + ZONE_STYLE.padding, y: rect.y + ZONE_STYLE.title + ZONE_STYLE.padding };
  return { x: rect.x + ZONE_STYLE.padding, y: rect.y + rect.height };
}
