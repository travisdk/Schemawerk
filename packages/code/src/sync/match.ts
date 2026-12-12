// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';
import { attributesOf } from '@schemawerk/diagram-er';
import { nodeMark } from './mark';

/** Så stor en del af kolonnerne skal være ens, før en tabel regnes som omdøbt. */
const RENAME_SHARE = 0.6;

export interface NodeMatch {
  /** Ny node (id) → den nuværende node, den svarer til. */
  readonly pairs: ReadonlyMap<string, DiagramNode>;
  /** Nuværende noder fra koden, som koden ikke længere har. */
  readonly gone: ReadonlySet<string>;
}

const columnsOf = (n: DiagramNode) => new Set(attributesOf(n).map((a) => a.name.toLowerCase()));

function alike(a: DiagramNode, b: DiagramNode): boolean {
  const [x, y] = [columnsOf(a), columnsOf(b)];
  const shared = [...x].filter((c) => y.has(c)).length;
  return shared >= 2 && shared / Math.max(x.size, y.size) >= RENAME_SHARE;
}

/**
 * Nuværende noder pr. nøgle. En kopi af en tabel bærer samme mærke; den node, der stadig hedder
 * som nøglen, vinder, og kopierne regnes som tegnet i hånden.
 */
function byKey(current: readonly DiagramNode[]): Map<string, DiagramNode> {
  const out = new Map<string, DiagramNode>();
  for (const node of current) {
    const key = nodeMark(node)?.key ?? node.text.toLowerCase();
    const old = out.get(key);
    if (!old || node.text.toLowerCase() === key) out.set(key, node);
  }
  return out;
}

export function matchNodes(
  current: readonly DiagramNode[],
  fresh: readonly DiagramNode[],
): NodeMatch {
  const keyed = byKey(current);
  const pairs = new Map<string, DiagramNode>();
  for (const node of fresh) {
    const old = keyed.get(node.text.toLowerCase());
    if (old) pairs.set(node.id, old);
  }
  const used = new Set([...pairs.values()].map((n) => n.id));
  const lost = [...keyed.values()].filter((n) => nodeMark(n) && !used.has(n.id));
  const added = fresh.filter((n) => !pairs.has(n.id));
  const gone = new Set(lost.map((n) => n.id));
  for (const old of lost) {
    const candidates = added.filter((n) => alike(old, n));
    const [only] = candidates;
    if (!only || candidates.length > 1 || lost.filter((n) => alike(n, only)).length > 1) continue;
    pairs.set(only.id, old);
    gone.delete(old.id);
  }
  return { pairs, gone };
}
