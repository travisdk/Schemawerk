// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setEdgeData,
  setEdgeType,
  setNodeData,
  setNodeText,
  type Command,
  type DiagramDocument,
  type Point,
} from '@schemawerk/core';
import { addFreeNode, connectNodes, findFreeSpot } from '@schemawerk/diagram-common';
import { classSpecOf, parseClassText, type ClassSpec } from './class-text';
import { CLASS_NODE, NOTE_LINK, NOTE_NODE, relationOf } from './constants';
import { layoutClassDiagram, measureClass, measureNote } from './layout';
import { t } from './messages';

/** Et ledigt standardnavn: "Klasse", "Klasse 2", … */
export function nextClassName(doc: DiagramDocument, base = t('default.className')): string {
  const names = new Set(doc.nodes.filter((n) => n.type === CLASS_NODE).map((n) => n.text));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

function occupied(doc: DiagramDocument) {
  return [...layoutClassDiagram(doc).nodes.values()];
}

export interface AddOptions {
  readonly id?: string;
  /** Øverste venstre hjørne; flyttes til nærmeste ledige plads. */
  readonly at: Point;
  /** Placér præcis her (fx ved dobbeltklik) i stedet for at lede efter en ledig plads. */
  readonly exact?: boolean;
}

export function addClass(
  doc: DiagramDocument,
  options: AddOptions & { readonly spec?: Partial<ClassSpec> },
): { command: Command; nodeId: string } {
  const spec: ClassSpec = {
    name: options.spec?.name ?? nextClassName(doc),
    stereotype: options.spec?.stereotype ?? null,
    attributes: options.spec?.attributes ?? [],
    operations: options.spec?.operations ?? [],
  };
  const probe = {
    id: '?',
    type: CLASS_NODE,
    text: spec.name,
    data: { attributes: [...spec.attributes], operations: [...spec.operations] },
  };
  const size = measureClass(probe);
  const position = options.exact ? options.at : findFreeSpot(occupied(doc), options.at, size);
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type: CLASS_NODE,
    text: spec.name,
    position,
    data: {
      ...(spec.stereotype ? { stereotype: spec.stereotype } : {}),
      attributes: [...spec.attributes],
      operations: [...spec.operations],
    },
  });
}

export function addNote(
  doc: DiagramDocument,
  options: AddOptions & { readonly text?: string },
): { command: Command; nodeId: string } {
  const text = options.text ?? t('default.noteText');
  const size = measureNote({ id: '?', type: NOTE_NODE, text, data: {} });
  const position = options.exact ? options.at : findFreeSpot(occupied(doc), options.at, size);
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type: NOTE_NODE,
    text,
    position,
  });
}

/** Sætter en klasses indhold. Tomt navn bevarer det gamle. null hvis intet ændres. */
export function setClassSpec(
  doc: DiagramDocument,
  nodeId: string,
  next: ClassSpec,
): Command | null {
  const node = doc.nodes.find((n) => n.id === nodeId && n.type === CLASS_NODE);
  if (!node) return null;
  const current = classSpecOf(node);
  const name = next.name.trim() || current.name;
  const commands: Command[] = [];
  const same = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((v, i) => v === b[i]);
  if (name !== current.name) commands.push(setNodeText(nodeId, name));
  if ((next.stereotype ?? null) !== current.stereotype) {
    commands.push(setNodeData(nodeId, 'stereotype', next.stereotype ?? undefined));
  }
  if (!same(next.attributes, current.attributes)) {
    commands.push(setNodeData(nodeId, 'attributes', [...next.attributes]));
  }
  if (!same(next.operations, current.operations)) {
    commands.push(setNodeData(nodeId, 'operations', [...next.operations]));
  }
  return commands.length > 0 ? composite(t('command.editClass'), commands) : null;
}

export function setClassText(doc: DiagramDocument, nodeId: string, text: string): Command | null {
  return setClassSpec(doc, nodeId, parseClassText(text));
}

export function setNoteText(doc: DiagramDocument, nodeId: string, text: string): Command | null {
  const node = doc.nodes.find((n) => n.id === nodeId && n.type === NOTE_NODE);
  const normalized = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .trim();
  if (!node || normalized === node.text) return null;
  return setNodeText(nodeId, normalized, t('command.editNote'));
}

export interface RelationText {
  readonly label?: string;
  readonly sourceLabel?: string;
  readonly targetLabel?: string;
}

/** Sætter en relations navn og multipliciteter (tomme felter fjernes). */
export function setRelationText(
  doc: DiagramDocument,
  edgeId: string,
  text: RelationText,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  const commands: Command[] = [];
  for (const key of ['label', 'sourceLabel', 'targetLabel'] as const) {
    const wanted = text[key]?.trim() ?? '';
    const current = typeof edge.data[key] === 'string' ? (edge.data[key] as string) : '';
    if (wanted !== current)
      commands.push(setEdgeData(edgeId, key, wanted || undefined, t('command.editRelation')));
  }
  return commands.length > 0 ? composite(t('command.editRelation'), commands) : null;
}

/**
 * Forbinder to elementer. Involverer forbindelsen en note, bliver den altid
 * en note-forbindelse; ellers bruges den valgte relationstype.
 */
export function connectElements(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  kind: string,
  id?: string,
): { command: Command; edgeId: string } | null {
  const source = doc.nodes.find((n) => n.id === sourceId);
  const target = doc.nodes.find((n) => n.id === targetId);
  if (!source || !target) return null;
  const involvesNote = source.type === NOTE_NODE || target.type === NOTE_NODE;
  if (involvesNote && source.type === NOTE_NODE && target.type === NOTE_NODE) return null;
  const type = involvesNote ? NOTE_LINK : kind;
  if (!relationOf(type)) return null;
  return connectNodes(doc, { ...(id ? { id } : {}), type, source: sourceId, target: targetId });
}

/** Skifter relationstype for en kant mellem to klasser. */
export function changeRelationKind(
  doc: DiagramDocument,
  edgeId: string,
  kind: string,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (
    !edge ||
    edge.type === kind ||
    edge.type === NOTE_LINK ||
    kind === NOTE_LINK ||
    !relationOf(kind)
  ) {
    return null;
  }
  return setEdgeType(edgeId, kind);
}
