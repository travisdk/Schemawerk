// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  allElements,
  type Command,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { arrangeLayered } from '@schemawerk/diagram-common';
import { arrangeDirection, CLASS_NODE, GENERALIZATION } from './constants';
import { measureNode } from './layout';
import { t } from './messages';

/** En basisklasse skjules, når mindst så mange andre klasser arver fra den. */
export const BASE_MIN_DERIVED = 3;

/** Navnet, der vises som stereotype: uden typeargumenter (`Entity<TId>` → `Entity`). */
export const baseName = (node: DiagramNode) => node.text.replace(/<.*$/s, '').trim();

/** Klasser, der arves af mindst `BASE_MIN_DERIVED` andre klasser (skjulte og synlige samlet). */
export function basesToHide(doc: DiagramDocument): string[] {
  const { nodes, edges } = allElements(doc);
  const classes = new Set(nodes.filter((n) => n.type === CLASS_NODE).map((n) => n.id));
  const derived = new Map<string, number>();
  for (const e of edges) {
    if (e.type !== GENERALIZATION || !classes.has(e.source) || !classes.has(e.target)) continue;
    derived.set(e.target, (derived.get(e.target) ?? 0) + 1);
  }
  return [...derived].filter(([, n]) => n >= BASE_MIN_DERIVED).map(([id]) => id);
}

/** Er der skjulte elementer i diagrammet? (Det er tilstanden for «Skjul fælles basisklasser».) */
export const hasHiddenBases = (doc: DiagramDocument) => (doc.hidden?.nodes.length ?? 0) > 0;

/** Navnene på de skjulte basisklasser, som en synlig klasse arver fra. */
function hiddenBasesOf(
  id: string,
  edges: readonly DiagramEdge[],
  byId: Map<string, DiagramNode>,
  hidden: ReadonlySet<string>,
) {
  const names: string[] = [];
  for (const e of edges) {
    const base =
      e.source === id && e.type === GENERALIZATION && hidden.has(e.target)
        ? byId.get(e.target)
        : undefined;
    if (base && !names.includes(baseName(base))) names.push(baseName(base));
  }
  return names;
}

/**
 * Sætter visningen: med `hide` skjules basisklasserne og forbindelserne til dem, uden `hide` vises alt
 * igen. Intet går tabt: de skjulte elementer ligger i `doc.hidden`, og de synlige arrangeres igen.
 */
export function applyBases(doc: DiagramDocument, hide: boolean, arrange = true): DiagramDocument {
  const all = allElements(doc);
  const hiddenIds = new Set(hide ? basesToHide(doc) : []);
  const byId = new Map(all.nodes.map((n) => [n.id, n]));
  const isVisible = (id: string) => !hiddenIds.has(id);
  const visibleEdges = all.edges.filter(
    (e) => byId.has(e.source) && byId.has(e.target) && isVisible(e.source) && isVisible(e.target),
  );
  const hiddenEdges = all.edges.filter(
    (e) =>
      byId.has(e.source) && byId.has(e.target) && !(isVisible(e.source) && isVisible(e.target)),
  );
  const visibleNodes = all.nodes
    .filter((n) => isVisible(n.id))
    .map((n) => withBases(n, all.edges, byId, hiddenIds));
  const hiddenNodes = all.nodes.filter((n) => !isVisible(n.id));
  const positions = arrange
    ? arrangeLayered(
        visibleNodes.map((n) => ({ id: n.id, ...measureNode(n) })),
        visibleEdges.map((e) => ({
          source: e.source,
          target: e.target,
          direction: arrangeDirection(e.type),
        })),
      )
    : new Map();
  const placed = visibleNodes.map((n) => {
    const p = positions.get(n.id);
    return p ? { ...n, data: { ...n.data, x: p.x, y: p.y } } : n;
  });
  const { hidden: _old, ...rest } = doc;
  return {
    ...rest,
    nodes: placed,
    edges: visibleEdges,
    ...(hiddenNodes.length > 0 ? { hidden: { nodes: hiddenNodes, edges: hiddenEdges } } : {}),
  };
}

/** En synlig klasse husker navnene på de skjulte basisklasser, så stereotypen kan vises. */
function withBases(
  node: DiagramNode,
  edges: readonly DiagramEdge[],
  byId: Map<string, DiagramNode>,
  hidden: ReadonlySet<string>,
): DiagramNode {
  const { hiddenBases: _old, ...data } = node.data;
  const names = hiddenBasesOf(node.id, edges, byId, hidden);
  return { ...node, data: names.length > 0 ? { ...data, hiddenBases: names } : data };
}

function restoreTo(target: DiagramDocument, label: string): Command {
  return { label, apply: (current) => ({ doc: target, inverse: restoreTo(current, label) }) };
}

/** Kommandoen til «Skjul fælles basisklasser»: én handling, som fortryd tager tilbage. */
export function basesCommand(hide: boolean): Command {
  const label = hide ? t('command.hideBases') : t('command.showBases');
  return {
    label,
    apply: (doc) => ({ doc: applyBases(doc, hide), inverse: restoreTo(doc, label) }),
  };
}
