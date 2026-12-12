// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';
import { nodeMark } from './mark';

/** Så stor en del af medlemmerne skal være ens, før en tabel eller klasse regnes som omdøbt. */
const RENAME_SHARE = 0.6;

export interface NodeMatch {
  /** Ny node (id) → den nuværende node, den svarer til. */
  readonly pairs: ReadonlyMap<string, DiagramNode>;
  /** Nuværende noder fra koden, som koden ikke længere har. */
  readonly gone: ReadonlySet<string>;
}

/** Hvad der identificerer en node i en diagramtype. */
export interface MatchRules {
  /** Den stabile nøgle ud fra nodens indhold (uden mærke). */
  keyOf(node: DiagramNode): string;
  /** Kolonne- eller medlemsnavnene (små), til genkendelse af omdøbninger. */
  membersOf(node: DiagramNode): ReadonlySet<string>;
  /** Findes noden stadig i koden under sin nøgle? Så kan den ikke være omdøbt. */
  stillInCode?(node: DiagramNode): boolean;
}

function alike(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  const shared = [...a].filter((c) => b.has(c)).length;
  return shared >= 2 && shared / Math.max(a.size, b.size) >= RENAME_SHARE;
}

/**
 * Nuværende noder pr. nøgle. En kopi bærer samme mærke; den node, der stadig hedder som nøglen,
 * vinder, og kopierne regnes som tegnet i hånden.
 */
function byKey(current: readonly DiagramNode[], rules: MatchRules): Map<string, DiagramNode> {
  const out = new Map<string, DiagramNode>();
  for (const node of current) {
    const key = nodeMark(node)?.key ?? rules.keyOf(node);
    const old = out.get(key);
    if (!old || rules.keyOf(node) === key) out.set(key, node);
  }
  return out;
}

/** Parrer de tiloversblevne, hvor der kun er én kandidat begge veje. */
function pairUnique(
  lost: readonly DiagramNode[],
  added: readonly DiagramNode[],
  same: (old: DiagramNode, fresh: DiagramNode) => boolean,
  found: (fresh: DiagramNode, old: DiagramNode) => void,
): void {
  for (const old of lost) {
    const candidates = added.filter((n) => same(old, n));
    const [only] = candidates;
    if (only && candidates.length === 1 && lost.filter((n) => same(n, only)).length === 1)
      found(only, old);
  }
}

export function matchNodes(
  current: readonly DiagramNode[],
  fresh: readonly DiagramNode[],
  rules: MatchRules,
): NodeMatch {
  const keyed = byKey(current, rules);
  const pairs = new Map<string, DiagramNode>();
  for (const node of fresh) {
    const key = rules.keyOf(node);
    const old = keyed.get(key);
    if (old) pairs.set(node.id, old);
    keyed.delete(key);
  }
  const lost = () => {
    const used = new Set([...pairs.values()].map((n) => n.id));
    return [...keyed.values()].filter((n) => nodeMark(n) && !used.has(n.id));
  };
  const added = () => fresh.filter((n) => !pairs.has(n.id));
  const pair = (node: DiagramNode, old: DiagramNode) => void pairs.set(node.id, old);
  // Samme navn et andet sted (flyttet navnerum), derefter omdøbt med de samme medlemmer.
  const moved = () => lost().filter((n) => !rules.stillInCode?.(n));
  pairUnique(moved(), added(), (a, b) => a.text === b.text, pair);
  pairUnique(moved(), added(), (a, b) => alike(rules.membersOf(a), rules.membersOf(b)), pair);
  return { pairs, gone: new Set(lost().map((n) => n.id)) };
}
