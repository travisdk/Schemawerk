// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import {
  BOUNDARY,
  CONTAINER,
  COMPONENT,
  PERSON,
  SHAPES,
  SYSTEM,
  isElementType,
  type BoundaryKind,
  type Shape,
} from './constants';

const text = (node: DiagramNode, key: string) =>
  typeof node.data[key] === 'string' ? (node.data[key] as string) : '';

export const descriptionOf = (node: DiagramNode) => text(node, 'description');
export const techOf = (node: DiagramNode) => text(node, 'tech');
export const iconOf = (node: DiagramNode): string | null => text(node, 'icon') || null;

/** Den system eller container elementet hører til (null for elementer på systemkonteksten). */
export const ownerOf = (node: DiagramNode | undefined): string | null =>
  node ? text(node, 'owner') || null : null;

/** Den grænse elementet ligger i (for indlejring; ikke det niveau det vises på). */
export const zoneOf = (node: DiagramNode): string | null => text(node, 'zone') || null;

export const isExternal = (node: DiagramNode | undefined) => node?.data.external === true;

export const shapeOf = (node: DiagramNode): Shape => {
  const value = text(node, 'shape');
  return (SHAPES as readonly string[]).includes(value) ? (value as Shape) : 'box';
};

export const boundaryKindOf = (node: DiagramNode): BoundaryKind =>
  text(node, 'kind') === 'system' || text(node, 'kind') === 'container'
    ? (text(node, 'kind') as BoundaryKind)
    : 'enterprise';

export const isBoundary = (node: DiagramNode | undefined) => node?.type === BOUNDARY;
/** Et element (person, system, container eller komponent), ikke en grænse. */
export const isElement = (node: DiagramNode | undefined) =>
  node !== undefined && isElementType(node.type);
export const isSystem = (node: DiagramNode | undefined) => node?.type === SYSTEM;
export const isContainer = (node: DiagramNode | undefined) => node?.type === CONTAINER;
export const isComponent = (node: DiagramNode | undefined) => node?.type === COMPONENT;
export const isPerson = (node: DiagramNode | undefined) => node?.type === PERSON;

/** Et system eller en container kan åbnes: systemer der ikke er eksterne, og alle containere. */
export const canOpen = (node: DiagramNode | undefined) =>
  (isSystem(node) && !isExternal(node)) || isContainer(node);

/** Det niveau et element vises på: null for systemkonteksten, ellers dets system eller container. */
export const levelOf = (node: DiagramNode | undefined): string | null => ownerOf(node);

/** Elementer på systemkonteksten: personer, systemer og virksomhedsgrænser. */
export const isTopLevel = (node: DiagramNode) => ownerOf(node) === null;

export const byIdOf = (doc: DiagramDocument) => new Map(doc.nodes.map((n) => [n.id, n]));

/** Niveauet en kant vises på: de elementer den forbinder (det ejede ende), ellers systemkonteksten. */
export function edgeLevel(doc: DiagramDocument, edge: DiagramEdge): string | null {
  const byId = byIdOf(doc);
  return ownerOf(byId.get(edge.source)) ?? ownerOf(byId.get(edge.target));
}

/** Elementer der vises på et niveau (ikke kanterne): samme regler som `visibleAt`. */
export function visibleAt(doc: DiagramDocument, scope: string | null): Set<string> {
  const byId = byIdOf(doc);
  const scoped = scope === null ? undefined : byId.get(scope);
  const hidden = hiddenAt(byId, scoped);
  const shown = new Set<string>();
  for (const node of doc.nodes) {
    if (hidden.has(node.id)) continue;
    const owner = ownerOf(node);
    if (scope === null) {
      if (owner === null && !isContainer(node) && !isComponent(node)) shown.add(node.id);
    } else if (owner === scope) {
      shown.add(node.id);
    } else if (owner === null && (isPerson(node) || isSystem(node))) {
      shown.add(node.id);
    }
  }
  if (scoped && isContainer(scoped)) addSiblings(doc, scoped, shown);
  return shown;
}

/** Systemet (på containerniveau) eller systemet og containeren (på komponentniveau) skjules på eget niveau. */
function hiddenAt(byId: Map<string, DiagramNode>, scoped: DiagramNode | undefined): Set<string> {
  const hidden = new Set<string>();
  if (!scoped) return hidden;
  if (isSystem(scoped)) hidden.add(scoped.id);
  const owner = ownerOf(scoped);
  if (owner && byId.has(owner)) hidden.add(owner);
  return hidden;
}

/** Containerne i samme system vises også på komponentniveau, som kontekst. */
function addSiblings(doc: DiagramDocument, scoped: DiagramNode, shown: Set<string>): void {
  const parent = ownerOf(scoped);
  for (const node of doc.nodes) {
    if (isContainer(node) && parent && ownerOf(node) === parent && node.id !== scoped.id)
      shown.add(node.id);
  }
}

/** Forbindelser mellem to elementer der vises på niveauet. */
export function edgesAt(doc: DiagramDocument, scope: string | null): DiagramEdge[] {
  const shown = visibleAt(doc, scope);
  return doc.edges.filter((e) => shown.has(e.source) && shown.has(e.target));
}

/** Indholdet af en grænse på det aktuelle niveau, i alle dybder (uden grænsen selv). */
export function membersOf(doc: DiagramDocument, boundaryId: string, shown: Set<string>) {
  const seen = new Set<string>([boundaryId]);
  const result: DiagramNode[] = [];
  const queue = [boundaryId];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const node of doc.nodes) {
      if (zoneOf(node) !== id || seen.has(node.id) || !shown.has(node.id)) continue;
      seen.add(node.id);
      result.push(node);
      if (isBoundary(node)) queue.push(node.id);
    }
  }
  return result;
}

/** Den mindste grænse der indeholder elementet som medlem (nærmeste først). */
export function boundariesOf(doc: DiagramDocument, id: string): string[] {
  const byId = byIdOf(doc);
  const result: string[] = [];
  let node = byId.get(id);
  while (node) {
    const zone = zoneOf(node);
    if (!zone || zone === id || result.includes(zone)) break;
    result.push(zone);
    node = byId.get(zone);
  }
  return result;
}
