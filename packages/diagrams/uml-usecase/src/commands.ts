// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setEdgeData,
  setEdgeType,
  setNodeData,
  setNodeText,
  type Command,
  type DiagramDocument,
  type LayoutResult,
  type Point,
  type Rect,
} from '@schemawerk/core';
import {
  addFreeNode,
  connectNodes,
  deleteElement,
  findFreeSpot,
  containerAt,
  exactPoint,
  moveNodeTo,
  pushOutside,
  snap,
} from '@schemawerk/diagram-common';
import {
  ACTOR_NODE,
  ASSOCIATION,
  GENERALIZATION,
  SYSTEM_NODE,
  USECASE_NODE,
  USECASE_RELATIONS,
} from './constants';
import { layoutUseCaseDiagram, measureUseCaseNode, systemOf, systemRects } from './layout';
import { t } from './messages';

export function normalizeName(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export interface AddOptions {
  readonly id?: string;
  readonly at: Point;
  readonly exact?: boolean;
  readonly text?: string;
}

function place(
  doc: DiagramDocument,
  type: string,
  text: string,
  at: Point,
  exact?: boolean,
): Point {
  const size = measureUseCaseNode({ id: '?', type, text, data: {} });
  if (exact) return at;
  const occupied = [...layoutUseCaseDiagram(doc).nodes.values()].filter(
    (n) => doc.nodes.find((d) => d.id === n.id)?.type !== SYSTEM_NODE,
  );
  return findFreeSpot(occupied, at, size);
}

export function addActor(doc: DiagramDocument, options: AddOptions) {
  const text = options.text ?? t('default.actor');
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type: ACTOR_NODE,
    text,
    position: place(doc, ACTOR_NODE, text, options.at, options.exact),
  });
}

export function addUseCase(
  doc: DiagramDocument,
  options: AddOptions & { readonly system?: string | null },
) {
  const text = options.text ?? t('default.useCase');
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type: USECASE_NODE,
    text,
    position: place(doc, USECASE_NODE, text, options.at, options.exact),
    ...(options.system ? { data: { system: options.system } } : {}),
  });
}

export function addSystem(_doc: DiagramDocument, options: AddOptions) {
  return addFreeNode({
    ...(options.id ? { id: options.id } : {}),
    type: SYSTEM_NODE,
    text: options.text ?? t('default.system'),
    position: options.at,
  });
}

/** Den mindste systemgrænse der indeholder punktet (uden hensyn til noden `exclude`). */
export function systemAt(doc: DiagramDocument, point: Point, exclude?: string): string | null {
  return containerAt({ ...point, width: 0, height: 0 }, systemRects(doc, exclude));
}

/** Systemgrænsen et element med sin øverste venstre hjørne i `at` ville havne i (kun use cases kan være medlemmer). */
export function systemDroppedIn(doc: DiagramDocument, id: string, at: Point): string | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (node?.type !== USECASE_NODE) return null;
  const { width, height } = measureUseCaseNode(node);
  return containerAt({ ...at, width, height }, systemRects(doc, id));
}

/** Udenfor en systemgrænse betyder helt udenfor: et element hænger aldrig halvt ind i den. */
function placeOutsideSystems(doc: DiagramDocument, id: string, at: Point, size: Rect): Point {
  const rect = { ...at, width: size.width, height: size.height };
  return exactPoint(pushOutside(rect, [...systemRects(doc, id).values()]));
}

/**
 * Flytter et element. En systemgrænse flytter sine use cases med; en use
 * case bliver medlem af den systemgrænse den slippes i (eller forlader den).
 */
export function moveElement(
  doc: DiagramDocument,
  id: string,
  to: Point,
  layout: LayoutResult = layoutUseCaseDiagram(doc),
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node) return null;
  const current = layout.nodes.get(id);
  if (!current) return null;
  const dx = snap(to.x) - snap(current.x);
  const dy = snap(to.y) - snap(current.y);

  if (node.type === SYSTEM_NODE) {
    if (dx === 0 && dy === 0) return null;
    const commands = doc.nodes
      .filter((n) => n.type === USECASE_NODE && systemOf(n) === id)
      .map((n) => {
        const p = layout.nodes.get(n.id);
        return p ? moveNodeTo(doc, n.id, { x: p.x + dx, y: p.y + dy }) : null;
      })
      .filter((c): c is Command => c !== null);
    const self = moveNodeTo(doc, id, { x: current.x + dx, y: current.y + dy });
    return composite(t('command.moveSystem'), [...(self ? [self] : []), ...commands]);
  }

  const commands: Command[] = [];
  const snapped = { x: snap(to.x), y: snap(to.y) };
  const after = systemDroppedIn(doc, id, snapped);
  const place =
    after === null && node.type !== SYSTEM_NODE
      ? placeOutsideSystems(doc, id, snapped, current)
      : to;
  const moved = moveNodeTo(doc, id, place);
  if (moved) commands.push(moved);
  if (node.type === USECASE_NODE) {
    const before = systemOf(node);
    if (before !== after) {
      // Husk den gamle rammes plads, så den bliver stående hvis den nu er tom.
      const oldRect = before ? layout.nodes.get(before) : undefined;
      if (before && oldRect) {
        const keep = moveNodeTo(doc, before, { x: oldRect.x, y: oldRect.y });
        if (keep) commands.push(keep);
      }
      commands.push(setNodeData(id, 'system', after ?? undefined, t('command.move')));
    }
  }
  return commands.length > 0 ? composite(t('command.move'), commands) : null;
}

/** Sletter et element. En systemgrænse slettes uden sine use cases (de bliver frie). */
export function deleteUseCaseElement(doc: DiagramDocument, id: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (node?.type !== SYSTEM_NODE) return deleteElement(doc, id);
  const release = doc.nodes
    .filter((n) => systemOf(n) === id)
    .map((n) => setNodeData(n.id, 'system', undefined, t('command.deleteSystem')));
  const remove = deleteElement(doc, id);
  return remove ? composite(t('command.deleteSystem'), [...release, remove]) : null;
}

/** Hvilken relation en forbindelse mellem to elementer skal være, givet brugerens valg. */
export function resolveKind(sourceType: string, targetType: string, wanted: string): string | null {
  if (sourceType === SYSTEM_NODE || targetType === SYSTEM_NODE) return null;
  if (sourceType === ACTOR_NODE && targetType === ACTOR_NODE) return GENERALIZATION;
  if (sourceType !== targetType) return ASSOCIATION;
  return USECASE_RELATIONS[wanted] ? wanted : ASSOCIATION;
}

export function connectUseCase(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  wanted: string,
  id?: string,
): { command: Command; edgeId: string } | null {
  const source = doc.nodes.find((n) => n.id === sourceId);
  const target = doc.nodes.find((n) => n.id === targetId);
  if (!source || !target) return null;
  const kind = resolveKind(source.type, target.type, wanted);
  if (!kind) return null;
  // Associationer går altid fra aktøren til use casen.
  const swap = kind === ASSOCIATION && target.type === ACTOR_NODE && source.type === USECASE_NODE;
  return connectNodes(doc, {
    ...(id ? { id } : {}),
    type: kind,
    source: swap ? targetId : sourceId,
    target: swap ? sourceId : targetId,
  });
}

export function changeUseCaseKind(
  doc: DiagramDocument,
  edgeId: string,
  kind: string,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge || edge.type === kind) return null;
  const type = (id: string) => doc.nodes.find((n) => n.id === id)?.type ?? '';
  return resolveKind(type(edge.source), type(edge.target), kind) === kind
    ? setEdgeType(edgeId, kind)
    : null;
}

export function renameElement(doc: DiagramDocument, id: string, text: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  const name = normalizeName(text);
  if (!node || !name || name === node.text) return null;
  return setNodeText(id, name);
}

/**
 * Sætter en associations navn. Teksten kommer fra relationsformularen som
 * JSON ({ "label": … }) eller som ren tekst.
 */
export function setAssociationLabel(
  doc: DiagramDocument,
  edgeId: string,
  text: string,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge || USECASE_RELATIONS[edge.type]?.style.labels === 'none') return null;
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
