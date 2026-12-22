// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type LineHandle,
  type LineHandles,
  type Point,
} from '@schemawerk/core';
import { snap } from '@schemawerk/diagram-common';
import { reconnect, setLineData } from './commands';
import { anchorOf, viaOf } from './layout';
import { anchorOn } from './line-path';

/** Den figur eller det ikon under et punkt (det øverste), ikke frie ender. */
function nodeAt(ctx: EditorContext, p: Point, except: readonly string[]): string | null {
  const hit = [...ctx.layout.nodes.values()]
    .filter((n) => n.data.kind !== 'point' && !except.includes(n.id))
    .filter((n) => p.x >= n.x && p.x <= n.x + n.width && p.y >= n.y && p.y <= n.y + n.height);
  const order = new Map(ctx.doc.nodes.map((n, i) => [n.id, i]));
  hit.sort((a, b) => (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0));
  return hit[0]?.id ?? null;
}

function handlesOf(ctx: EditorContext, edgeId: string): readonly LineHandle[] {
  const laid = ctx.layout.edges.get(edgeId);
  const edge = ctx.doc.edges.find((e) => e.id === edgeId);
  if (!laid || !edge) return [];
  const via = viaOf(edge);
  const keys = laid.data.keys as readonly Point[];
  const list: LineHandle[] = [
    { id: 'source', kind: 'end', at: laid.sourcePoint },
    { id: 'target', kind: 'end', at: laid.targetPoint },
    ...via.map((p, i): LineHandle => ({ id: `via:${i}`, kind: 'bend', at: p })),
  ];
  // Midtpunkter mellem nøglepunkterne: trækkes ud til nye knækpunkter (kun mellem de egentlige knæk).
  keys.slice(1).forEach((b, i) => {
    const a = keys[i] as Point;
    list.push({ id: `add:${i}`, kind: 'add', at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
  });
  return list;
}

const round = (p: Point, alt: boolean): Point => ({
  x: alt ? Math.round(p.x) : snap(p.x, 8),
  y: alt ? Math.round(p.y) : snap(p.y, 8),
});

function dropEnd(
  ctx: EditorContext,
  edgeId: string,
  end: 'source' | 'target',
  point: Point,
): EditorEffect | null {
  const edge = ctx.doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  const other = end === 'source' ? edge.target : edge.source;
  const hit = nodeAt(ctx, point, [other]);
  const laid = hit ? ctx.layout.nodes.get(hit) : undefined;
  const reconnected = reconnect(ctx.doc, edgeId, end, hit ? { node: hit } : { at: point });
  if (!reconnected) return null;
  const anchor = laid ? anchorOn({ ...laid }, point) : undefined;
  const key = `${end}At`;
  const set = setLineData(ctx.doc, edgeId, key, anchor ? { x: anchor.x, y: anchor.y } : undefined);
  const hasAnchor = anchorOf(edge, end) !== undefined;
  const commands = [reconnected, ...(anchor || hasAnchor ? (set ? [set] : []) : [])];
  return { command: composite(reconnected.label, commands), select: edgeId };
}

/** Træk i et håndtag: ender kobles til en figur (eller sættes fri), knækpunkter flyttes eller fjernes. */
function dropHandle(
  ctx: EditorContext,
  edgeId: string,
  handle: string,
  point: Point,
  alt: boolean,
): EditorEffect | null {
  if (handle === 'source' || handle === 'target') return dropEnd(ctx, edgeId, handle, point);
  const edge = ctx.doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  const via = viaOf(edge);
  const at = round(point, alt);
  const [kind, raw, action] = handle.split(':');
  const index = Number(raw);
  const next = [...via];
  if (kind === 'via' && action === 'remove') next.splice(index, 1);
  else if (kind === 'via') next[index] = at;
  else if (kind === 'add') next.splice(index, 0, at);
  else return null;
  const command = setVia(ctx.doc, edgeId, next);
  return command ? { command, select: edgeId } : null;
}

/** Gemmer knækpunkterne på en linje; ingen knækpunkter fjerner feltet. */
function setVia(doc: DiagramDocument, edgeId: string, via: readonly Point[]) {
  return setLineData(
    doc,
    edgeId,
    'via',
    via.length > 0 ? via.map((p) => ({ x: p.x, y: p.y })) : undefined,
  );
}

/** Fjerner et knækpunkt (dobbeltklik på håndtaget). */
export function removeBend(doc: DiagramDocument, edgeId: string, index: number) {
  const edge = doc.edges.find((e) => e.id === edgeId);
  return edge
    ? setVia(
        doc,
        edgeId,
        viaOf(edge).filter((_, i) => i !== index),
      )
    : null;
}

export const lineHandles: LineHandles = {
  handles: handlesOf,
  drop: (ctx, edgeId, handle, point, options) =>
    dropHandle(ctx, edgeId, handle, point, options.alt),
};
