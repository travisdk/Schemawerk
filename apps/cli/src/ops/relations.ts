// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import { UserError } from '../types';
import {
  added,
  applyCommand,
  applyEffect,
  contextOf,
  describeIds,
  edgeIds,
  type Workspace,
} from './context';

export interface NewRelation {
  readonly source: string;
  readonly target: string;
  /** Relationstype (fx "uml.generalization"); udeladt: typens første. */
  readonly kind?: string;
  readonly label?: string;
}

export interface RelationPatch {
  readonly id: string;
  readonly kind?: string;
  readonly label?: string;
  /** Klassediagram: multiplicitet i hver ende. */
  readonly sourceLabel?: string;
  readonly targetLabel?: string;
  /** ER: kardinalitet i hver ende (one, zero-or-one, one-or-more, zero-or-more). */
  readonly sourceCardinality?: string;
  readonly targetCardinality?: string;
}

function checkNodes(ws: Workspace, ...ids: string[]): void {
  for (const id of ids) {
    if (!ws.doc.nodes.some((n) => n.id === id))
      throw new UserError(
        `No element with id ${id}. Existing ids: ${describeIds(ws.doc)}. Use add_elements first.`,
      );
  }
}

function checkKind(ws: Workspace, kind: string): void {
  const kinds = ws.type.connectionKinds ?? [];
  if (!kinds.some((k) => k.id === kind))
    throw new UserError(
      `Unknown relation kind "${kind}". Valid kinds: ${kinds.map((k) => k.id).join(', ')}.`,
    );
}

/** Sætter en kants tekst. Klassediagrammets kanter tager også multipliciteter som JSON. */
function setLabels(ws: Workspace, id: string, patch: RelationPatch): DiagramDocument {
  const { type, doc } = ws;
  const structured = patch.sourceLabel !== undefined || patch.targetLabel !== undefined;
  if (patch.label === undefined && !structured) return doc;
  if (type.canEditText && !type.canEditText(doc, id))
    throw new UserError(`The relation ${id} cannot have a label in ${type.id}.`);
  const text = structured
    ? JSON.stringify({
        label: patch.label,
        sourceLabel: patch.sourceLabel,
        targetLabel: patch.targetLabel,
      })
    : (patch.label ?? '');
  const command = type.editText(contextOf(ws, id), id, text);
  return command ? applyCommand(doc, command, `Label of ${id}`) : doc;
}

/** Typer uden frie relationer (mindmap) bygges med `parent` i stedet. */
export function assertRelationsSupported(ws: Workspace): void {
  if (!ws.type.connect || !ws.type.connectionKinds?.length)
    throw new UserError(
      `Diagram type "${ws.type.id}" has no free relations. Create elements with add_elements and a parent instead.`,
    );
}

/** `kind` er den type typen faktisk valgte; den kan afvige fra den ønskede (fx mellem to aktører). */
export function addRelation(
  ws: Workspace,
  input: NewRelation,
): { doc: DiagramDocument; id: string; kind: string } {
  const { type, doc } = ws;
  assertRelationsSupported(ws);
  checkNodes(ws, input.source, input.target);
  const kind = input.kind ?? type.connectionKinds?.[0]?.id ?? '';
  checkKind(ws, kind);
  const before = edgeIds(doc);
  const effect = type.connect?.(contextOf(ws), input.source, input.target, kind);
  if (!effect?.command)
    throw new UserError(
      `${input.source} cannot be connected to ${input.target} with "${kind}" in ${type.id}; ` +
        'the diagram rules do not allow it (for example the wrong element types or a duplicate).',
    );
  let next = applyEffect(doc, effect, 'Connect');
  const id = added(before, edgeIds(next))[0];
  if (!id) throw new UserError('The relation was not created.');
  next = setLabels({ type, doc: next }, id, { id, ...(input.label ? { label: input.label } : {}) });
  const actual = next.edges.find((e) => e.id === id)?.type ?? kind;
  return { doc: next, id, kind: actual };
}

/** ER-kardinaliteter ændres med typens egne handlinger (cardinality-source-…). */
function setCardinality(
  ws: Workspace,
  id: string,
  end: 'source' | 'target',
  value: string,
): DiagramDocument {
  const action = ws.type.actions?.find((a) => a.id === `cardinality-${end}-${value}`);
  if (!action)
    throw new UserError(`Diagram type "${ws.type.id}" has no cardinality "${value}" for ${end}.`);
  const ctx = contextOf(ws, id);
  return applyEffect(
    ws.doc,
    action.isEnabled(ctx) ? action.run(ctx) : null,
    `Cardinality of ${id}`,
  );
}

export function updateRelation(ws: Workspace, patch: RelationPatch): DiagramDocument {
  const { type } = ws;
  let doc = ws.doc;
  if (!doc.edges.some((e) => e.id === patch.id))
    throw new UserError(
      `No relation with id ${patch.id}. Existing ids: ${describeIds(doc)}. ` +
        'Elements are changed with update_elements.',
    );
  if (patch.kind !== undefined) {
    checkKind(ws, patch.kind);
    const effect = type.setConnectionKind?.(contextOf({ type, doc }, patch.id), patch.kind);
    if (!effect?.command && doc.edges.find((e) => e.id === patch.id)?.type !== patch.kind)
      throw new UserError(`The relation ${patch.id} cannot change to "${patch.kind}".`);
    doc = applyEffect(doc, effect ?? null, `Kind of ${patch.id}`);
  }
  doc = setLabels({ type, doc }, patch.id, patch);
  for (const end of ['source', 'target'] as const) {
    const value = patch[`${end}Cardinality`];
    if (value !== undefined) doc = setCardinality({ type, doc }, patch.id, end, value);
  }
  return doc;
}
