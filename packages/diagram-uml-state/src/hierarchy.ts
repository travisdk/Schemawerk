// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@diagrammix/core';
import { STATE_NODE } from './constants';

/**
 * Sammensatte tilstande: et element kan ligge inde i en tilstand
 * (`data.parent` = tilstandens id). Tilstanden er så en ramme om sit indhold.
 */
export const PARENT_KEY = 'parent';

/** Den gemte forælder (uden kontrol af om den findes). */
export function storedParent(node: DiagramNode): string | null {
  const value = node.data[PARENT_KEY];
  return typeof value === 'string' && value ? value : null;
}

export interface StateTree {
  /** Gyldig forælder pr. node (kun tilstande der findes, og aldrig i ring). */
  readonly parent: ReadonlyMap<string, string | null>;
  /** Børn pr. forælder (null = diagrammets øverste niveau), i dokumentets rækkefølge. */
  readonly children: ReadonlyMap<string | null, readonly DiagramNode[]>;
  /** Dybde: 0 på øverste niveau. */
  readonly depth: ReadonlyMap<string, number>;
}

export function stateTree(doc: DiagramDocument): StateTree {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const raw = new Map<string, string | null>();
  for (const n of doc.nodes) {
    const p = storedParent(n);
    raw.set(n.id, p && p !== n.id && byId.get(p)?.type === STATE_NODE ? p : null);
  }
  // Ringe (A i B i A) brydes: noden der lukker ringen, lægges øverst.
  const parent = new Map<string, string | null>();
  for (const n of doc.nodes) {
    const seen = new Set<string>([n.id]);
    let p = raw.get(n.id) ?? null;
    let ok = true;
    while (p) {
      if (seen.has(p)) {
        ok = false;
        break;
      }
      seen.add(p);
      p = raw.get(p) ?? null;
    }
    parent.set(n.id, ok ? (raw.get(n.id) ?? null) : null);
  }
  const children = new Map<string | null, DiagramNode[]>();
  for (const n of doc.nodes) {
    const p = parent.get(n.id) ?? null;
    children.set(p, [...(children.get(p) ?? []), n]);
  }
  const depth = new Map<string, number>();
  const depthOf = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    const p = parent.get(id) ?? null;
    const d = p ? depthOf(p) + 1 : 0;
    depth.set(id, d);
    return d;
  };
  for (const n of doc.nodes) depthOf(n.id);
  return { parent, children, depth };
}

/** Alt indhold i en tilstand (børn, børnebørn …). */
export function descendantsOf(tree: StateTree, id: string): string[] {
  const result: string[] = [];
  const visit = (p: string) => {
    for (const c of tree.children.get(p) ?? []) {
      result.push(c.id);
      visit(c.id);
    }
  };
  visit(id);
  return result;
}

/** Forældre, bedsteforældre … op til øverste niveau. */
export function ancestorsOf(tree: StateTree, id: string): string[] {
  const result: string[] = [];
  let p = tree.parent.get(id) ?? null;
  while (p) {
    result.push(p);
    p = tree.parent.get(p) ?? null;
  }
  return result;
}

export function hasChildren(tree: StateTree, id: string): boolean {
  return (tree.children.get(id)?.length ?? 0) > 0;
}
