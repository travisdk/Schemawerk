// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  insertEdge,
  removeEdge,
  removeNode,
  setEdgeData,
  setNodeText,
  setStyle,
  createId,
  type Command,
  type DiagramDocument,
  type DiagramEdge,
  type JsonObject,
  type Point,
} from '@schemawerk/core';
import { addFreeNode, findFreeSpot } from '@schemawerk/diagram-common';
import { EXTERNAL_NODE, FLOW_EDGE, PROCESS_NODE, STORE_NODE, portEdge } from './constants';
import { t } from './messages';
import {
  boundaryOf,
  flowName,
  levelOf,
  nextNumber,
  nodeById,
  parentFlows,
  parentOf,
  subtree,
} from './model';

export interface AddOptions {
  readonly id?: string;
  readonly type: string;
  readonly parent: string | null;
  readonly text?: string;
  /** Ellers det næste ledige; en kopi af et datalager beholder originalens. */
  readonly number?: number;
  /** Øverste venstre hjørne; flyttes til nærmeste ledige plads, når `occupied` er givet. */
  readonly at: Point;
  readonly size?: { readonly width: number; readonly height: number };
  readonly occupied?: readonly (Point & { width: number; height: number })[];
}

const DEFAULT_NAMES: Readonly<Record<string, string>> = {
  [PROCESS_NODE]: 'default.process',
  [STORE_NODE]: 'default.store',
  [EXTERNAL_NODE]: 'default.external',
};

export function addElement(doc: DiagramDocument, options: AddOptions) {
  const { type, parent, size, occupied } = options;
  const position = size && occupied ? findFreeSpot(occupied, options.at, size) : options.at;
  const numbered: JsonObject =
    type === EXTERNAL_NODE ? {} : { number: options.number ?? nextNumber(doc, type, parent) };
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type,
    text: options.text ?? t(DEFAULT_NAMES[type] as 'default.process'),
    position,
    data: { ...numbered, ...(parent ? { parent } : {}) },
  });
}

export interface FlowOptions {
  readonly id?: string;
  readonly label?: string;
}

/**
 * En datastrøm mellem to elementer på samme niveau, eller mellem en port på kanten og et element i
 * det åbne underdiagram (`scope`). Reglerne håndhæves ikke her; de giver advarsler.
 */
export function connectFlow(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  scope: string | null,
  options: FlowOptions = {},
): { command: Command; edgeId: string } | null {
  const port = portEdge(sourceId) ?? portEdge(targetId);
  const ends = port
    ? boundaryEnds(doc, port, portEdge(sourceId) ? targetId : sourceId, scope)
    : plainEnds(doc, sourceId, targetId);
  if (!ends) return null;
  const edgeId = options.id ?? createId('e');
  const label = options.label ?? ends.label;
  const data = { ...(label ? { label } : {}), ...ends.data };
  const edge = { id: edgeId, type: FLOW_EDGE, source: ends.source, target: ends.target, data };
  return { edgeId, command: insertEdge(edge, undefined, t('command.addFlow')) };
}

function plainEnds(doc: DiagramDocument, source: string, target: string) {
  const [from, to] = [nodeById(doc, source), nodeById(doc, target)];
  if (!from || !to || source === target || parentOf(from) !== parentOf(to)) return null;
  return { source, target, label: '', data: {} };
}

function boundaryEnds(doc: DiagramDocument, edgeId: string, inner: string, scope: string | null) {
  if (!scope || parentOf(nodeById(doc, inner)) !== scope) return null;
  const flow = parentFlows(doc, scope).find((f) => f.edge.id === edgeId);
  if (!flow) return null;
  const { edge, input } = flow;
  return {
    source: input ? edge.source : inner,
    target: input ? inner : edge.target,
    label: flowName(edge),
    data: { level: scope, boundary: edge.id },
  };
}

export function renameElement(doc: DiagramDocument, id: string, name: string): Command | null {
  const node = nodeById(doc, id);
  const next = name.trim();
  if (!node || !next || next === node.text) return null;
  return setNodeText(id, next, t('command.rename'));
}

/** Strømmene i underdiagrammerne, der fører en strøm videre (også i flere niveauer). */
function refinements(doc: DiagramDocument, ids: ReadonlySet<string>): DiagramEdge[] {
  const found: DiagramEdge[] = [];
  const seen = new Set(ids);
  for (let size = -1; size !== seen.size;) {
    size = seen.size;
    for (const e of doc.edges) {
      if (seen.has(e.id) || !seen.has(boundaryOf(e) ?? '')) continue;
      seen.add(e.id);
      found.push(e);
    }
  }
  return found;
}

/** Navnet på en strøm; strømme i underdiagrammer med samme navn følger med. */
export function renameFlow(doc: DiagramDocument, id: string, name: string): Command | null {
  const edge = doc.edges.find((e) => e.id === id);
  const next = name.trim();
  if (!edge || next === flowName(edge)) return null;
  const following = refinements(doc, new Set([id])).filter((e) => flowName(e) === flowName(edge));
  return composite(
    t('command.rename'),
    [edge, ...following].map((e) => setEdgeData(e.id, 'label', next || undefined)),
  );
}

function dropEdges(doc: DiagramDocument, edges: readonly DiagramEdge[]): Command[] {
  return edges.flatMap((e) => [
    ...(doc.styles[e.id] ? [setStyle(e.id, undefined)] : []),
    removeEdge(e.id),
  ]);
}

/**
 * Sletter en strøm eller et element. Med et element ryger dets underdiagrammer og alle deres
 * strømme; med en strøm de strømme, der fører den videre.
 */
export function deleteDfdElement(doc: DiagramDocument, id: string): Command | null {
  const edge = doc.edges.find((e) => e.id === id);
  if (edge)
    return composite(
      t('command.deleteFlow'),
      dropEdges(doc, [...refinements(doc, new Set([id])), edge]),
    );
  if (!nodeById(doc, id)) return null;
  const gone = subtree(doc, id);
  const touched = doc.edges.filter(
    (e) => gone.has(e.source) || gone.has(e.target) || gone.has(levelOf(doc, e) ?? ''),
  );
  const ids = new Set(touched.map((e) => e.id));
  return composite(t('command.delete'), [
    ...dropEdges(doc, [...refinements(doc, ids), ...touched]),
    ...[...gone].flatMap((n) => (doc.styles[n] ? [setStyle(n, undefined)] : [])),
    ...[...gone].reverse().map((n) => removeNode(n, t('command.delete'))),
  ]);
}
