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
  moveNodeTo,
  type Outline,
  occupiedRects,
} from '@schemawerk/diagram-common';
import {
  ARROW,
  BOUNDARY,
  CONTAINER,
  COMPONENT,
  PERSON,
  PERSON_ICON,
  RELATIONS,
  SHAPES,
  SYSTEM,
  isElementType,
  type BoundaryKind,
  type Shape,
  BOUNDARY_SIZE,
} from './constants';
import { layoutC4 } from './layout';
import { measureBox } from './measure';
import { t } from './messages';
import { iconOf, isBoundary, isElement, isExternal, ownerOf, zoneOf } from './model';
import { composeLabel, splitRelation, splitText, textOf } from './text';

export { composeLabel };

export interface AddOptions {
  readonly id?: string;
  readonly at: Point;
  /** Præcis placering (ingen søgning efter en ledig plads). */
  readonly exact?: boolean;
  /** Niveauet elementet oprettes på (system eller container); null på systemkonteksten. */
  readonly scope?: string | null;
  readonly text?: string;
  readonly description?: string;
  readonly technology?: string;
  readonly external?: boolean;
  readonly shape?: Shape;
  readonly icon?: string | null;
  readonly color?: string;
  readonly zone?: string | null;
  readonly boundaryKind?: BoundaryKind;
}

const DEFAULTS: Readonly<Record<string, string>> = {
  [PERSON]: t('default.person'),
  [SYSTEM]: t('default.system'),
  [CONTAINER]: t('default.container'),
  [COMPONENT]: t('default.component'),
  [BOUNDARY]: t('default.boundary'),
};

/** Hvilket niveau en ny node hører til, ud fra hvor den oprettes. */
export function ownerFor(type: string, scope: string | null | undefined, doc: DiagramDocument) {
  const owner = scope ? doc.nodes.find((n) => n.id === scope) : undefined;
  if (!owner) return null;
  if (type === CONTAINER) return owner.type === SYSTEM ? owner.id : ownerOf(owner);
  if (type === COMPONENT) return owner.type === CONTAINER ? owner.id : null;
  if (type === BOUNDARY) return owner.type === SYSTEM || owner.type === CONTAINER ? owner.id : null;
  return null;
}

/**
 * Den ledige plads nærmest `at` på det viste niveau; grænsen `zone` (og dem om den) er det tilladt at
 * ligge i. Personer og systemer vises også på konteksten, så dér skal pladsen også være ledig.
 */
export function freeAt(
  doc: DiagramDocument,
  options: AddOptions & { readonly type?: string },
  size: { width: number; height: number },
): Point {
  const scope = options.scope ?? null;
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const within = new Set<string>();
  for (let id = options.zone; id && !within.has(id);) {
    within.add(id);
    const node = byId.get(id);
    id = node ? (zoneOf(node) ?? undefined) : undefined;
  }
  const shared = options.type === PERSON || options.type === SYSTEM;
  const levels = scope && shared ? [scope, null] : [scope];
  const occupied = levels.flatMap((level) =>
    occupiedRects(layoutC4(doc, { scope: level }).nodes, within),
  );
  return findFreeSpot(occupied, options.at, size);
}

function dataOf(options: AddOptions, type: string, owner: string | null): JsonObject {
  const icon = options.icon === undefined && type === PERSON ? PERSON_ICON : options.icon;
  return {
    ...(owner ? { owner } : {}),
    ...(options.zone ? { zone: options.zone } : {}),
    ...(options.description ? { description: options.description } : {}),
    ...(options.technology ? { tech: options.technology } : {}),
    ...(options.external ? { external: true } : {}),
    ...(options.shape && options.shape !== 'box' ? { shape: options.shape } : {}),
    ...(icon ? { icon } : {}),
    ...(options.color ? { color: options.color } : {}),
    ...(type === BOUNDARY ? { kind: options.boundaryKind ?? 'enterprise' } : {}),
  };
}

/** Opretter et element eller en grænse på et niveau; ejeren sættes af niveauet. */
export function addElement(doc: DiagramDocument, type: string, options: AddOptions) {
  const text = options.text ?? DEFAULTS[type] ?? '';
  const owner = ownerFor(type, options.scope, doc);
  const data = dataOf(options, type, owner);
  const probe: DiagramNode = { id: '?', type, text, data };
  const size = type === BOUNDARY ? BOUNDARY_SIZE : measureBox(probe);
  const position =
    type === BOUNDARY || options.exact ? options.at : freeAt(doc, { ...options, type }, size);
  return addFreeNode({
    ...(options.id ? { id: options.id } : { id: createId('n') }),
    type,
    text,
    data,
    position,
  });
}

/** Sletter et element. En grænse slettes uden sit indhold, som rykker et niveau op. */
export function deleteC4Element(doc: DiagramDocument, id: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!isBoundary(node) || !node) return deleteElement(doc, id);
  const parent = node.data.zone as string | undefined;
  const release = doc.nodes
    .filter((n) => n.data.zone === id)
    .map((n) => setNodeData(n.id, 'zone', parent, t('command.deleteBoundary')));
  const remove = deleteElement(doc, id);
  return remove ? composite(t('command.deleteBoundary'), [...release, remove]) : null;
}

export function connect(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  kind: string,
  id?: string,
): { command: Command; edgeId: string } | null {
  const element = (nodeId: string) => isElement(doc.nodes.find((n) => n.id === nodeId));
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

/** Elementer og grænser kan have tekst og ikon; relationer kan ikke. */
const canDecorate = (node: DiagramNode) => isElementType(node.type) || isBoundary(node);

/** Teksten fra redigeringsformularen (JSON) eller ren tekst: navn, teknologi og beskrivelse. */
export function editElementText(doc: DiagramDocument, id: string, value: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || !canDecorate(node)) return null;
  const parts = splitText(value);
  const commands: Command[] = [];
  const name = parts.name || node.text;
  if (name !== node.text) commands.push(setNodeText(id, name));
  if (isBoundary(node))
    return commands.length ? composite(t('command.editElement'), commands) : null;
  const tech = parts.technology;
  if (tech !== textOf(node, 'tech'))
    commands.push(setNodeData(id, 'tech', tech || undefined, t('command.editElement')));
  if (parts.description !== textOf(node, 'description'))
    commands.push(
      setNodeData(id, 'description', parts.description || undefined, t('command.editElement')),
    );
  return commands.length > 0 ? composite(t('command.editElement'), commands) : null;
}

/** Teksten på en relation: beskrivelse og teknologi; etiketten er beskrivelsen og teknologien i [...]. */
export function setLinkText(doc: DiagramDocument, edgeId: string, text: string): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  const parts = splitRelation(text);
  const label = composeLabel(parts.label, parts.technology);
  const commands: Command[] = [];
  if (label !== textOf(edge, 'label'))
    commands.push(setEdgeData(edgeId, 'label', label || undefined, t('command.editRelation')));
  if (parts.technology !== textOf(edge, 'technology'))
    commands.push(
      setEdgeData(edgeId, 'technology', parts.technology || undefined, t('command.editRelation')),
    );
  return commands.length ? composite(t('command.editRelation'), commands) : null;
}

export function setElementIcon(
  doc: DiagramDocument,
  id: string,
  ref: string | null,
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || !canDecorate(node) || iconOf(node) === ref) return null;
  return setNodeData(id, 'icon', ref ?? undefined, t('command.icon'));
}

export function setElementColor(
  doc: DiagramDocument,
  id: string,
  color: string | null,
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || (node.data.color ?? null) === color) return null;
  return setNodeData(id, 'color', color ?? undefined, t('command.color'));
}

export function setElementExternal(
  doc: DiagramDocument,
  id: string,
  external: boolean,
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || !isElement(node) || isExternal(node) === external) return null;
  return setNodeData(id, 'external', external ? true : undefined, t('command.external'));
}

export function setElementShape(doc: DiagramDocument, id: string, shape: Shape): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || node.type !== CONTAINER || !SHAPES.includes(shape)) return null;
  const current = typeof node.data.shape === 'string' ? node.data.shape : 'box';
  if (current === shape) return null;
  return setNodeData(id, 'shape', shape === 'box' ? undefined : shape, t('command.shape'));
}

/** Den grænse der indeholder punktet (den mindste), på det viste niveau. */
export function boundaryAt(
  doc: DiagramDocument,
  scope: string | null,
  point: Point,
  exclude?: string,
) {
  const frames = new Map<string, Outline>();
  for (const [id, n] of layoutC4(doc, { scope }).nodes)
    if (isBoundary(doc.nodes.find((d) => d.id === id))) frames.set(id, n);
  return containerAt({ ...point, width: 0, height: 0 }, frames, exclude);
}

/** Flytter et element ind i en grænse eller ud af den; ejeren ændres ikke. */
export function zoneDroppedIn(doc: DiagramDocument, scope: string | null, id: string, at: Point) {
  return doc.nodes.some((n) => n.id === id) ? boundaryAt(doc, scope, at, id) : null;
}

export function moveElement(doc: DiagramDocument, id: string, to: Point): Command | null {
  return moveNodeTo(doc, id, to);
}

/** Har et element endnu ingen grænse, og skal den så sættes ved flytning? */
export function setZone(doc: DiagramDocument, id: string, zone: string | null): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || (node.data.zone ?? null) === zone) return null;
  return setNodeData(id, 'zone', zone ?? undefined, t('command.editElement'));
}
