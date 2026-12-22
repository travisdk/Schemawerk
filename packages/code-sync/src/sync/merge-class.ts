// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  CodeChange,
  CodeClassChoices,
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
} from '@schemawerk/core';
import { CLASS_NODE, measureNode } from '@schemawerk/diagram-uml-class';
import { mergeMembers } from './class-members';
import { CLASS_EDGES } from './class-relations';
import { edgeMark, nodeMark } from './mark';
import {
  attributeLines,
  classKey,
  markClassDocument,
  memberKey,
  operationLines,
} from './mark-class';
import { matchNodes, type MatchRules, type NodeMatch } from './match';
import type { MergeResult } from './merge-er';
import { placeNew } from './place';
import { mergeRelations } from './relations';

export interface ClassMergeOptions {
  /** Fjern intet: koden kunne kun læses delvist (syntaksfejl). */
  readonly keepRemoved?: boolean;
  readonly settings: CodeClassChoices;
  /** Valgene ved første import; udeladt: `settings`. */
  readonly imported?: CodeClassChoices;
  /** Nøgler på alle typer i koden: en klasse der stadig findes, er ikke omdøbt, selv om den fravælges. */
  readonly inCode?: ReadonlySet<string>;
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
  return { ...merged, data: { ...merged.data, code: fresh.data.code ?? null } };
}

function remember(node: DiagramNode, options: ClassMergeOptions): DiagramNode {
  const mark = node.data.code;
  if (!mark || typeof mark !== 'object' || Array.isArray(mark)) return node;
  const code = {
    ...mark,
    settings: options.settings,
    imported: options.imported ?? options.settings,
  } as unknown as DiagramNode['data'][string];
  return { ...node, data: { ...node.data, code } };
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
    // Bliver en klasse fra koden stående (syntaksfejl), skal den huske de samme valg som resten.
    if (options.keepRemoved || !match.gone.has(old.id)) return [remember(old, options)];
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
  const fresh = markClassDocument(imported, options.settings, options.imported);
  const keep = options.keepRemoved ?? false;
  const classes = current.nodes.filter((n) => n.type === CLASS_NODE);
  const match = matchNodes(classes, fresh.nodes, {
    ...CLASS_NODES,
    stillInCode: (n) => options.inCode?.has(classKey(n)) ?? false,
  });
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
  // Diagrammets egne valg (fx linjeføringen under '@document') hører ikke til et element og bliver.
  const styles = Object.fromEntries(
    Object.entries(current.styles).filter(([id]) => id.startsWith('@') || ids.has(id)),
  );
  return {
    document: { ...current, nodes, edges: relations.edges, styles },
    changes: [...changes, ...relations.changes],
  };
}
