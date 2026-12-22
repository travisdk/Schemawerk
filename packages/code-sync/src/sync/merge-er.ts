// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange, DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { attributeJson, attributesOf, indexJson, measureEntity } from '@schemawerk/diagram-er';
import { mergeColumns, mergeIndexes } from './er-columns';
import { ER_EDGES } from './er-relations';
import { edgeMark, markDocument, markNode, markOfEntity, nodeMark, type EfSource } from './mark';
import { matchNodes, type MatchRules, type NodeMatch } from './match';
import { placeNew } from './place';
import { mergeRelations } from './relations';

export interface MergeOptions {
  /** Fjern intet: koden kunne kun læses delvist (syntaksfejl). */
  readonly keepRemoved?: boolean;
  /** Kilden koden er læst fra; huskes på tabellerne. */
  readonly source?: EfSource;
}

export interface MergeResult {
  readonly document: DiagramDocument;
  readonly changes: CodeChange[];
}

interface Context {
  readonly relationOf: (freshId: string) => string;
  readonly keep: boolean;
  readonly source: EfSource | undefined;
  readonly changes: CodeChange[];
}

/** En tabel kendes på sit navn og sine kolonner. */
const ER_NODES: MatchRules = {
  keyOf: (n) => n.text.toLowerCase(),
  membersOf: (n) => new Set(attributesOf(n).map((a) => a.name.toLowerCase())),
};

/** En parret tabel: navn, kolonner og indekser efter koden; id, placering og resten som før. */
function mergedNode(old: DiagramNode, fresh: DiagramNode, ctx: Context): DiagramNode {
  if (old.text !== fresh.text) {
    const detail = `was ${old.text}`;
    ctx.changes.push({ kind: 'renamed', element: 'table', name: fresh.text, detail });
  }
  const columns = mergeColumns(old, fresh, ctx.relationOf, ctx.keep);
  const indexes = mergeIndexes(old, fresh, ctx.keep);
  ctx.changes.push(...columns.changes, ...indexes.changes);
  const data: Record<string, unknown> = {
    ...old.data,
    attributes: columns.list.map(attributeJson),
    indexes: indexes.list.map(indexJson),
  };
  if (indexes.list.length === 0) delete data.indexes;
  return markNode(
    { ...old, text: fresh.text, data: data as DiagramNode['data'] },
    markOfEntity(fresh),
    ctx.source,
  );
}

/** Fremmednøgler må ikke pege på kanter, der er væk. */
function unlink(node: DiagramNode, edges: ReadonlySet<string>): DiagramNode {
  const columns = attributesOf(node);
  if (!columns.some((a) => a.relation && !edges.has(a.relation))) return node;
  const next = columns.map((a) =>
    a.relation && !edges.has(a.relation) ? { ...a, relation: null, references: null } : a,
  );
  return { ...node, data: { ...node.data, attributes: next.map(attributeJson) } };
}

function mergeNodes(
  current: DiagramDocument,
  fresh: DiagramDocument,
  match: NodeMatch,
  ctx: Context,
): { kept: DiagramNode[]; added: DiagramNode[] } {
  const next = new Map<string, DiagramNode>();
  const added: DiagramNode[] = [];
  for (const node of fresh.nodes) {
    const old = match.pairs.get(node.id);
    if (old) next.set(old.id, mergedNode(old, node, ctx));
    else {
      ctx.changes.push({ kind: 'added', element: 'table', name: node.text });
      const columns = attributesOf(node).map((a) =>
        attributeJson({ ...a, relation: a.relation ? ctx.relationOf(a.relation) : null }),
      );
      const linked = { ...node, data: { ...node.data, attributes: columns } };
      added.push(markNode(linked, markOfEntity(node), ctx.source));
    }
  }
  const kept = current.nodes.flatMap((old) => {
    const merged = next.get(old.id);
    if (merged) return [merged];
    if (ctx.keep || !match.gone.has(old.id)) return [old];
    ctx.changes.push({ kind: 'removed', element: 'table', name: old.text });
    return [];
  });
  return { kept, added };
}

/** Fletter et netop importeret ER-diagram (`fresh`) ind i det nuværende. */
export function mergeEr(
  current: DiagramDocument,
  imported: DiagramDocument,
  options: MergeOptions = {},
): MergeResult {
  const fresh = markDocument(imported, options.source);
  const keep = options.keepRemoved ?? false;
  const match = matchNodes(current.nodes, fresh.nodes, ER_NODES);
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
    ER_EDGES,
  );
  const ctx: Context = {
    relationOf: (id) => relations.ids.get(id) ?? id,
    keep,
    source: options.source,
    changes: [],
  };
  const { kept, added } = mergeNodes(current, fresh, match, ctx);
  const edgeIds = new Set(relations.edges.map((e) => e.id));
  const linked = [...kept, ...added].map((n) => unlink(n, edgeIds));
  const newIds = new Set(added.map((n) => n.id));
  const placed = linked.filter((n) => !newIds.has(n.id));
  const fresher = linked.filter((n) => newIds.has(n.id));
  const nodes = [...placed, ...placeNew(placed, fresher, relations.edges, measureEntity)];
  const ids = new Set([...nodes.map((n) => n.id), ...edgeIds]);
  // Diagrammets egne valg (fx linjeføringen under '@document') hører ikke til et element og bliver.
  const styles = Object.fromEntries(
    Object.entries(current.styles).filter(([id]) => id.startsWith('@') || ids.has(id)),
  );
  return {
    document: { ...current, nodes, edges: relations.edges, styles },
    changes: [...ctx.changes, ...relations.changes],
  };
}

/** Sandt hvis diagrammet har mindst ét element fra en kodeimport. */
export const hasCodeMarks = (doc: DiagramDocument) => doc.nodes.some((n) => nodeMark(n) !== null);
