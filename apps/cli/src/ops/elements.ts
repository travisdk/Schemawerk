// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  deleteElements,
  type DiagramAction,
  type DiagramDocument,
  type Point,
} from '@schemawerk/core';
import { UserError, type LogicType } from '../types';
import {
  added,
  applyCommand,
  applyEffect,
  contextOf,
  describeIds,
  nodeIds,
  type Workspace,
} from './context';

export interface NewElement {
  /** Handlingens id (fx "add-class"); udeladt: typens første oprettelseshandling. */
  readonly kind?: string;
  readonly text?: string;
  readonly at?: Point;
  /** Forælder/udgangspunkt (fx moren i et mindmap, eller en tilstand der får en undertilstand). */
  readonly parent?: string;
  readonly color?: string;
}

export interface ElementPatch {
  readonly id: string;
  readonly text?: string;
  readonly position?: Point;
  /** Farve-id fra typens farvevalg; null fjerner farven. */
  readonly color?: string | null;
}

/** Handlinger der kan oprette noder: alle "add-…" handlinger. */
export function creationActions(type: LogicType): readonly DiagramAction[] {
  return (type.actions ?? []).filter((a) => a.id.startsWith('add-'));
}

function findAction(type: LogicType, kind: string | undefined): DiagramAction {
  const actions = creationActions(type);
  const wanted = kind === undefined ? actions[0] : actions.find((a) => matches(a.id, kind));
  if (wanted) return wanted;
  const valid = actions.map((a) => a.id).join(', ');
  throw new UserError(
    kind === undefined
      ? `Diagram type "${type.id}" cannot add elements.`
      : `Unknown element kind "${kind}" for ${type.id}. Valid kinds: ${valid}.`,
  );
}

const matches = (id: string, kind: string) => id === kind || id === `add-${kind}`;

function setColor(ws: Workspace, id: string, color: string | null): DiagramDocument {
  const { type, doc } = ws;
  const choices = type.colorChoices ?? [];
  if (!type.setColor || choices.length === 0)
    throw new UserError(`Diagram type "${type.id}" does not support colors.`);
  if (color !== null && !choices.some((c) => c.id === color))
    throw new UserError(
      `Unknown color "${color}". Valid colors: ${choices.map((c) => c.id).join(', ')}.`,
    );
  return applyEffect(doc, type.setColor(contextOf(ws, id), color), `Color ${id}`);
}

function setText(ws: Workspace, id: string, text: string): DiagramDocument {
  const { type, doc } = ws;
  if (type.canEditText && !type.canEditText(doc, id))
    throw new UserError(`The element ${id} has no editable text.`);
  const command = type.editText(contextOf(ws, id), id, text);
  return command ? applyCommand(doc, command, `Text of ${id}`) : doc;
}

/** Opretter ét element med typens egen handling og sætter evt. tekst og farve. */
export function addElement(ws: Workspace, input: NewElement): { doc: DiagramDocument; id: string } {
  const { type, doc } = ws;
  const action = findAction(type, input.kind);
  if (input.parent && !doc.nodes.some((n) => n.id === input.parent))
    throw new UserError(
      `Parent ${input.parent} does not exist. Existing ids: ${describeIds(doc)}.`,
    );
  // Typer med et træ (mindmap) bruger den valgte node som forælder; rod er standard.
  const selection = input.parent ?? (action.id === 'add-child' ? type.defaultSelection(doc) : null);
  // I diagrammer med niveauer er forælderen det underdiagram, elementet lægges i.
  const scope = type.levels ? (input.parent ?? null) : null;
  const ctx = contextOf(ws, selection, input.at, scope);
  if (!action.isEnabled(ctx))
    throw new UserError(
      `"${action.id}" is not possible here` +
        (action.id === 'add-substate' || action.id === 'add-child'
          ? ' (give a valid parent).'
          : '.'),
    );
  const before = nodeIds(doc);
  let next = applyEffect(doc, action.run(ctx), action.id);
  const created = added(before, nodeIds(next));
  const id = created[0];
  if (!id) throw new UserError(`"${action.id}" did not create an element.`);
  if (input.text !== undefined) next = setText({ type, doc: next }, id, input.text);
  if (input.color !== undefined) next = setColor({ type, doc: next }, id, input.color);
  return { doc: next, id };
}

/** Ændrer tekst, position og farve på eksisterende noder. */
export function updateElement(ws: Workspace, patch: ElementPatch): DiagramDocument {
  const { type } = ws;
  let doc = ws.doc;
  if (!doc.nodes.some((n) => n.id === patch.id))
    throw new UserError(
      `No element with id ${patch.id}. Existing ids: ${describeIds(doc)}. ` +
        'Relations are changed with update_relations.',
    );
  if (patch.text !== undefined) doc = setText({ type, doc }, patch.id, patch.text);
  if (patch.position) {
    if (type.canDrag && !type.canDrag(doc, patch.id))
      throw new UserError(`The element ${patch.id} cannot be moved.`);
    const effect = type.moveNode?.(contextOf({ type, doc }, patch.id), patch.id, patch.position);
    if (!effect) throw new UserError(`Diagram type "${type.id}" does not support moving elements.`);
    doc = applyEffect(doc, effect, `Move ${patch.id}`);
  }
  if (patch.color !== undefined) doc = setColor({ type, doc }, patch.id, patch.color);
  return doc;
}

/** Fjerner noder og/eller kanter (en node tager sine relationer med). */
export function removeElements(ws: Workspace, ids: readonly string[]): DiagramDocument {
  const { type, doc } = ws;
  const known = new Set([...doc.nodes.map((n) => n.id), ...doc.edges.map((e) => e.id)]);
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length > 0)
    throw new UserError(`Unknown id(s): ${missing.join(', ')}. Existing ids: ${describeIds(doc)}.`);
  const effect = deleteElements(type, contextOf(ws), ids, (d) => type.layout(d), 'Delete');
  if (!effect) throw new UserError(`Diagram type "${type.id}" cannot delete ${ids.join(', ')}.`);
  return applyEffect(doc, effect, 'Delete');
}
