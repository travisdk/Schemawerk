// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange, DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { CLASS_NODE, measureNode } from '@schemawerk/diagram-uml-class';
import { mergeMembers } from './class-members';
import { CLASS_EDGES } from './class-relations';
import { edgeMark, nodeMark } from './mark';
import {
  attributeLines,
  classKey,
  markClassDocument,
  markClassNode,
  memberKey,
  operationLines,
  type ClassSettings,
} from './mark-class';
import { matchNodes, type MatchRules, type NodeMatch } from './match';
import type { MergeResult } from './merge-er';
import { placeNew } from './place';
import { mergeRelations } from './relations';

export interface ClassMergeOptions {
  /** Fjern intet: koden kunne kun læses delvist (syntaksfejl). */
  readonly keepRemoved?: boolean;
  readonly settings: ClassSettings;
}

const CLASS_NODES: MatchRules = {
  keyOf: classKey,
  membersOf: (n) =>
    new Set([...attributeLines(n), ...operationLines(n)].map((l) => memberKey(l).toLowerCase())),
};

/** Det koden ejer ud over navn og medlemmer. */
const OWNED = new Set(['stereotype', 'namespace', 'module', 'language']);

/** En parret klasse: navn og medlemmer efter koden; id, placering og resten som før. */
function mergedNode(
  old: DiagramNode,
  fresh: DiagramNode,
  options: ClassMergeOptions,
  changes: CodeChange[],
): DiagramNode {
  const name = fresh.text;
  if (old.text !== name)
    changes.push({ kind: 'renamed', element: 'class', name, detail: `was ${old.text}` });
  const [was, is] = [old.data.stereotype ?? '–', fresh.data.stereotype ?? '–'];
  if (was !== is)
    changes.push({
      kind: 'changed',
      element: 'class',
      name,
      detail: `stereotype ${String(was)} → ${String(is)}`,
    });
  const known = new Set(nodeMark(old)?.members ?? []);
  const keep = options.keepRemoved ?? false;
  const attributes = mergeMembers(name, attributeLines(old), attributeLines(fresh), known, keep);
  const operations = mergeMembers(name, operationLines(old), operationLines(fresh), known, keep);
  changes.push(...attributes.changes, ...operations.changes);
  const data: Record<string, unknown> = {
    ...Object.fromEntries(Object.entries(old.data).filter(([key]) => !OWNED.has(key))),
    ...Object.fromEntries(Object.entries(fresh.data).filter(([key]) => OWNED.has(key))),
    attributes: attributes.list,
    operations: operations.list,
  };
  const merged = { ...old, text: name, data: data as DiagramNode['data'] };
  // Mærket husker kun det koden leverede, ikke det der er skrevet i diagrammet.
  return {
    ...merged,
    data: { ...merged.data, code: markClassNode(fresh, options.settings).data.code ?? null },
  };
}

function mergeNodes(
  current: DiagramDocument,
  fresh: DiagramDocument,
  match: NodeMatch,
  options: ClassMergeOptions,
  changes: CodeChange[],
): { kept: DiagramNode[]; added: DiagramNode[] } {
  const next = new Map<string, DiagramNode>();
  const added: DiagramNode[] = [];
  for (const node of fresh.nodes) {
    const old = match.pairs.get(node.id);
    if (old) next.set(old.id, mergedNode(old, node, options, changes));
    else {
      changes.push({ kind: 'added', element: 'class', name: node.text });
      added.push(node);
    }
  }
  const kept = current.nodes.flatMap((old) => {
    const merged = next.get(old.id);
    if (merged) return [merged];
    if (options.keepRemoved || !match.gone.has(old.id)) return [old];
    changes.push({ kind: 'removed', element: 'class', name: old.text });
    return [];
  });
  return { kept, added };
}

/** Fletter et netop importeret klassediagram (`imported`) ind i det nuværende. */
export function mergeClass(
  current: DiagramDocument,
  imported: DiagramDocument,
  options: ClassMergeOptions,
): MergeResult {
  const fresh = markClassDocument(imported, options.settings);
  const keep = options.keepRemoved ?? false;
  const classes = current.nodes.filter((n) => n.type === CLASS_NODE);
  const match = matchNodes(classes, fresh.nodes, CLASS_NODES);
  const nodeId = (id: string) => match.pairs.get(id)?.id ?? id;
  const names = new Map(
    [...current.nodes, ...fresh.nodes.map((n) => ({ ...n, id: nodeId(n.id) }))].map((n) => [
      n.id,
      n.text,
    ]),
  );
  const lost = (e: DiagramEdge) => !keep && (match.gone.has(e.source) || match.gone.has(e.target));
  const relations = mergeRelations(
    current,
    fresh,
    nodeId,
    (id) => names.get(id) ?? id,
    (e) => lost(e) || (!keep && edgeMark(e) !== null),
    CLASS_EDGES,
  );
  const changes: CodeChange[] = [];
  const { kept, added } = mergeNodes(current, fresh, match, options, changes);
  const nodes = [...kept, ...placeNew(kept, added, relations.edges, measureNode)];
  const ids = new Set([...nodes.map((n) => n.id), ...relations.edges.map((e) => e.id)]);
  const styles = Object.fromEntries(Object.entries(current.styles).filter(([id]) => ids.has(id)));
  return {
    document: { ...current, nodes, edges: relations.edges, styles },
    changes: [...changes, ...relations.changes],
  };
}
