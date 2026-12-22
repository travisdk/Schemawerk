// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  removeEdge,
  removeNode,
  setNodeData,
  setNodeText,
  setStyle,
  type Command,
  type DiagramDocument,
  type Point,
} from '@schemawerk/core';
import { addFreeNode, findFreeSpot } from '@schemawerk/diagram-common';
import { ENTITY_NODE } from './constants';
import {
  attributeJson,
  attributesOf,
  entitySpecOf,
  formatAttribute,
  parseAttribute,
  type Attribute,
  type EntitySpec,
} from './entity';
import { layoutErDiagram, measureEntity } from './layout';
import { nextEntityName, uniqueAttributes, uniqueEntityName } from './names';
import { t } from './messages';

export interface AddOptions {
  readonly id?: string;
  /** Øverste venstre hjørne; flyttes til nærmeste ledige plads, medmindre `exact`. */
  readonly at: Point;
  readonly exact?: boolean;
  readonly spec?: Partial<EntitySpec>;
}

export function addEntity(
  doc: DiagramDocument,
  options: AddOptions,
): { command: Command; nodeId: string } {
  const name = uniqueEntityName(doc, options.spec?.name ?? nextEntityName(doc));
  const attributes = uniqueAttributes(options.spec?.attributes ?? []).map(attributeJson);
  const size = measureEntity({ id: '?', type: ENTITY_NODE, text: name, data: { attributes } });
  const occupied = [...layoutErDiagram(doc).nodes.values()];
  const position = options.exact ? options.at : findFreeSpot(occupied, options.at, size);
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type: ENTITY_NODE,
    text: name,
    position,
    data: { attributes },
  });
}

/** Entiteten som tekst: navnet på første linje, derefter én attribut pr. linje. */
export function formatEntityText(spec: EntitySpec): string {
  return [spec.name, ...spec.attributes.map(formatAttribute)].join('\n');
}

export function parseEntityText(text: string): EntitySpec {
  const [name = '', ...lines] = text.replace(/\r\n?/g, '\n').split('\n');
  const attributes = lines.map(parseAttribute).filter((a): a is Attribute => a !== null);
  return { name: name.trim(), attributes };
}

/**
 * Bevarer koblingen til relationer, når attributterne redigeres som tekst:
 * først parres attributter med samme navn, derefter de resterende i
 * rækkefølge (så en omdøbt fremmednøgle beholder sin relation).
 */
function keepLinks(previous: readonly Attribute[], next: readonly Attribute[]): Attribute[] {
  const used = new Set<number>();
  const partner = next.map((a) => {
    const i = previous.findIndex((p, index) => !used.has(index) && p.name === a.name);
    if (i >= 0) used.add(i);
    return i;
  });
  const free = previous.map((_, i) => i).filter((i) => !used.has(i));
  return next.map((a, index) => {
    let i = partner[index] ?? -1;
    if (i < 0) i = free.shift() ?? -1;
    const old = i >= 0 ? previous[i] : undefined;
    if (!old) return a;
    // Kommentar, relation og reference findes ikke altid i tekstformen; de følger med.
    return {
      ...a,
      comment: a.comment ?? old.comment,
      relation: a.fk ? old.relation : null,
      references: a.fk ? old.references : null,
    };
  });
}

/**
 * Sætter en entitets navn og attributter. Fjernes en fremmednøgle der hører
 * til en relation, fjernes relationen også. null hvis intet ændres.
 */
export function setEntitySpec(
  doc: DiagramDocument,
  nodeId: string,
  next: EntitySpec,
): Command | null {
  const node = doc.nodes.find((n) => n.id === nodeId && n.type === ENTITY_NODE);
  if (!node) return null;
  const current = entitySpecOf(node);
  const name = uniqueEntityName(doc, next.name.trim() || current.name, nodeId);
  const attributes = uniqueAttributes(keepLinks(current.attributes, next.attributes));
  const commands: Command[] = [];
  if (name !== current.name) commands.push(setNodeText(nodeId, name, t('command.editEntity')));
  const json = attributes.map(attributeJson);
  if (JSON.stringify(json) !== JSON.stringify(current.attributes.map(attributeJson)))
    commands.push(setNodeData(nodeId, 'attributes', json, t('command.editEntity')));
  // Relationer hvis fremmednøgle forsvandt.
  const kept = new Set(attributes.map((a) => a.relation));
  for (const old of current.attributes) {
    if (!old.relation || kept.has(old.relation)) continue;
    if (doc.edges.some((e) => e.id === old.relation)) commands.push(...dropEdge(doc, old.relation));
  }
  return commands.length > 0 ? composite(t('command.editEntity'), commands) : null;
}

export function setEntityText(doc: DiagramDocument, nodeId: string, text: string): Command | null {
  return setEntitySpec(doc, nodeId, parseEntityText(text));
}

/** Fjerner en kant (og dens stil) som delkommandoer. */
function dropEdge(doc: DiagramDocument, edgeId: string): Command[] {
  return [...(doc.styles[edgeId] ? [setStyle(edgeId, undefined)] : []), removeEdge(edgeId)];
}

/** Attributter i andre entiteter der peger på en af kanterne; deres kobling ryddes. */
function unlinkCommands(doc: DiagramDocument, edgeIds: ReadonlySet<string>): Command[] {
  const commands: Command[] = [];
  for (const node of doc.nodes) {
    if (node.type !== ENTITY_NODE) continue;
    const attributes = attributesOf(node);
    if (!attributes.some((a) => a.relation && edgeIds.has(a.relation))) continue;
    const next = attributes.map((a) =>
      a.relation && edgeIds.has(a.relation) ? { ...a, relation: null, references: null } : a,
    );
    commands.push(setNodeData(node.id, 'attributes', next.map(attributeJson)));
  }
  return commands;
}

/**
 * Sletter en entitet (med dens relationer) eller en relation. Fremmednøgler
 * i andre entiteter mister koblingen til de slettede relationer, men bliver.
 */
export function deleteErElement(doc: DiagramDocument, id: string): Command | null {
  const edge = doc.edges.find((e) => e.id === id);
  if (edge)
    return composite(t('command.deleteRelation'), [
      ...unlinkCommands(doc, new Set([id])),
      ...dropEdge(doc, id),
    ]);
  const node = doc.nodes.find((n) => n.id === id);
  if (!node) return null;
  const incident = doc.edges.filter((e) => e.source === id || e.target === id).map((e) => e.id);
  const others = { ...doc, nodes: doc.nodes.filter((n) => n.id !== id) };
  return composite(t('command.deleteEntity'), [
    ...unlinkCommands(others, new Set(incident)),
    ...incident.flatMap((e) => dropEdge(doc, e)),
    ...(doc.styles[id] ? [setStyle(id, undefined)] : []),
    removeNode(id, t('command.deleteEntity')),
  ]);
}
