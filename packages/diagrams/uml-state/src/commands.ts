// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setEdgeData,
  setNodeData,
  setNodeText,
  type Command,
  type DiagramDocument,
  type Point,
} from '@schemawerk/core';
import { addFreeNode, connectNodes, findFreeSpot } from '@schemawerk/diagram-common';
import { FINAL_NODE, INITIAL_NODE, STATE_NODE, TRANSITION } from './constants';
import { ancestorsOf, PARENT_KEY, stateTree } from './hierarchy';
import { activitiesOf, layoutStateDiagram, measureStateNode } from './layout';
import { t } from './messages';

/** En tilstands tekstform: første linje er navnet, resten aktiviteter (fx "entry / tænd lys"). */
export interface StateSpec {
  readonly name: string;
  readonly activities: readonly string[];
}

export function formatStateText(spec: StateSpec): string {
  return [spec.name, ...spec.activities].join('\n');
}

export function parseStateText(text: string): StateSpec {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^-{2,}$/.test(l));
  return { name: lines[0] ?? '', activities: lines.slice(1) };
}

export function nextStateName(doc: DiagramDocument, base = t('default.state')): string {
  const names = new Set(doc.nodes.filter((n) => n.type === STATE_NODE).map((n) => n.text));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

export interface AddOptions {
  readonly id?: string;
  readonly at: Point;
  readonly exact?: boolean;
}

export function addStateNode(
  doc: DiagramDocument,
  type: string,
  options: AddOptions & {
    readonly spec?: Partial<StateSpec>;
    /** Den sammensatte tilstand elementet skal ligge i (null/udeladt = øverste niveau). */
    readonly parent?: string | null;
  },
) {
  const text = type === STATE_NODE ? (options.spec?.name ?? nextStateName(doc)) : '';
  const activities = type === STATE_NODE ? [...(options.spec?.activities ?? [])] : [];
  const size = measureStateNode({ id: '?', type, text, data: { activities } });
  const parent = options.parent ?? null;
  // Rammerne om det nye element tæller ikke som optaget plads.
  const around = parent ? new Set([parent, ...ancestorsOf(stateTree(doc), parent)]) : new Set();
  const position = options.exact
    ? options.at
    : findFreeSpot(
        [...layoutStateDiagram(doc).nodes.values()].filter((r) => !around.has(r.id)),
        options.at,
        size,
      );
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type,
    text,
    position,
    data: {
      ...(activities.length > 0 ? { activities } : {}),
      ...(parent ? { [PARENT_KEY]: parent } : {}),
    },
  });
}

export function setStateText(doc: DiagramDocument, id: string, text: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id && n.type === STATE_NODE);
  if (!node) return null;
  const spec = parseStateText(text);
  const commands: Command[] = [];
  const name = spec.name || node.text;
  if (name !== node.text) commands.push(setNodeText(id, name, t('command.editState')));
  const current = activitiesOf(node);
  const same =
    current.length === spec.activities.length && current.every((a, i) => a === spec.activities[i]);
  if (!same) {
    commands.push(
      setNodeData(
        id,
        'activities',
        spec.activities.length > 0 ? [...spec.activities] : undefined,
        t('command.editState'),
      ),
    );
  }
  return commands.length > 0 ? composite(t('command.editState'), commands) : null;
}

/** Om en transition fra source til target er tilladt i et tilstandsdiagram. */
export function canTransition(doc: DiagramDocument, sourceId: string, targetId: string): boolean {
  const source = doc.nodes.find((n) => n.id === sourceId);
  const target = doc.nodes.find((n) => n.id === targetId);
  if (!source || !target) return false;
  if (source.type === FINAL_NODE || target.type === INITIAL_NODE) return false;
  if (sourceId === targetId) return source.type === STATE_NODE;
  return true;
}

export function connectStates(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  id?: string,
  label?: string,
): { command: Command; edgeId: string } | null {
  if (!canTransition(doc, sourceId, targetId)) return null;
  // Flere transitioner mellem samme tilstande er normalt (forskellige hændelser).
  return connectNodes(
    doc,
    {
      ...(id ? { id } : {}),
      type: TRANSITION,
      source: sourceId,
      target: targetId,
      ...(label ? { data: { label } } : {}),
    },
    { allowSelf: true, allowDuplicate: true },
  );
}

export function setTransitionLabel(
  doc: DiagramDocument,
  edgeId: string,
  text: string,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  let label = text;
  try {
    const parsed = JSON.parse(text) as { label?: unknown };
    if (typeof parsed.label === 'string') label = parsed.label;
  } catch {
    // ren tekst
  }
  const wanted = label.replace(/\s+/g, ' ').trim();
  const current = typeof edge.data.label === 'string' ? edge.data.label : '';
  return wanted === current
    ? null
    : setEdgeData(edgeId, 'label', wanted || undefined, t('command.editTransition'));
}
