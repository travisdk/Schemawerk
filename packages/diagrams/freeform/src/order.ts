// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Command, DiagramDocument, DiagramNode } from '@schemawerk/core';
import { t } from './messages';
import { expandGroups } from './groups';

/** Dokumentets rækkefølge er tegnerækkefølgen: det der står sidst, ligger forrest. */
function setOrder(order: readonly string[], label: string): Command {
  return {
    label,
    apply(doc) {
      const byId = new Map(doc.nodes.map((n) => [n.id, n]));
      const nodes = order.flatMap((id) => byId.get(id) ?? []);
      const previous = doc.nodes.map((n) => n.id);
      return { doc: { ...doc, nodes }, inverse: setOrder(previous, label) };
    },
  };
}

export type OrderMove = 'front' | 'back' | 'forward' | 'backward';

/** De markerede elementer (med grupperne) flyttes i rækkefølgen og bevarer deres indbyrdes orden. */
export function reorder(
  doc: DiagramDocument,
  ids: readonly string[],
  move: OrderMove,
): Command | null {
  const chosen = new Set(expandGroups(doc, ids));
  const list = doc.nodes.map((n) => n.id);
  const moved = list.filter((id) => chosen.has(id));
  if (moved.length === 0) return null;
  let next: string[];
  if (move === 'front') next = [...list.filter((id) => !chosen.has(id)), ...moved];
  else if (move === 'back') next = [...moved, ...list.filter((id) => !chosen.has(id))];
  else next = step(list, chosen, move === 'forward' ? 1 : -1);
  if (next.every((id, i) => id === list[i])) return null;
  return setOrder(next, t('command.order'));
}

/** Ét trin: hvert valgt element bytter plads med det nærmeste ikke-valgte i retningen. */
function step(list: readonly string[], chosen: ReadonlySet<string>, direction: 1 | -1): string[] {
  const out = [...list];
  const indices = out.map((_, i) => i).filter((i) => chosen.has(out[i] as string));
  if (direction === 1) indices.reverse();
  for (const i of indices) {
    const j = i + direction;
    if (j < 0 || j >= out.length || chosen.has(out[j] as string)) continue;
    [out[i], out[j]] = [out[j] as string, out[i] as string];
  }
  return out;
}

/** Elementer i tegnerækkefølge, bagerst først. */
export const drawingOrder = (doc: DiagramDocument): readonly DiagramNode[] => doc.nodes;
