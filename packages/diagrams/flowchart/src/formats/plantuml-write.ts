// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Grafen skrives som PlantUMLs strukturerede sætninger; pile, der ikke passer ind, tælles.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { colorPaint, laneOf } from '@schemawerk/diagram-common';
import { colorIdOf, isFlow, isLane, labelOf, roleOf, shapeOf } from '../model';
import { graphOf, joinOf, reachable, type Graph } from './plantuml-graph';
import { ENDING_OF } from './plantuml-shapes';

interface Writer {
  readonly graph: Graph;
  readonly nodes: ReadonlyMap<string, DiagramNode>;
  readonly laneNames: ReadonlyMap<string, string>;
  readonly lines: string[];
  readonly written: Set<string>;
  readonly used: Set<string>;
  lane: string | null;
  depth: number;
}

const oneLine = (text: string) => text.replace(/\n/g, '\\n');
const paren = (label: string) => (label ? ` (${oneLine(label)})` : '');

function emit(w: Writer, line: string): void {
  w.lines.push(`${'  '.repeat(w.depth)}${line}`);
}

function switchLane(w: Writer, node: DiagramNode): void {
  const lane = laneOf(node);
  if (!lane || lane === w.lane) return;
  w.lane = lane;
  w.lines.push(`|${w.laneNames.get(lane) ?? ''}|`);
}

function statementOf(node: DiagramNode): string {
  const role = roleOf(node);
  if (role === 'start') return 'start';
  if (role === 'end') return 'stop';
  const color = colorIdOf(node);
  const prefix = color ? `${colorPaint(color, 'light').fill}:` : ':';
  return `${prefix}${oneLine(node.text)}${ENDING_OF[shapeOf(node)] ?? ';'}`;
}

const nested = (w: Writer, body: () => void) => {
  w.depth += 1;
  body();
  w.depth -= 1;
};

/** Grenen, der løber tilbage til beslutningen: while-løkken. */
function loopBranch(w: Writer, id: string, out: readonly DiagramEdge[]) {
  return out.find((e) => {
    if (w.graph.back.has(e.id)) return false;
    const inside = reachable(w.graph, e.target);
    return [...inside].some((n) =>
      (w.graph.out.get(n) ?? []).some((x) => x.target === id && w.graph.back.has(x.id)),
    );
  });
}

function writeWhile(w: Writer, node: DiagramNode, loop: DiagramEdge, stop: Set<string>) {
  const exit = (w.graph.out.get(node.id) ?? []).find((e) => e.id !== loop.id);
  w.used.add(loop.id);
  const is = labelOf(loop) ? ` is${paren(labelOf(loop))}` : '';
  emit(w, `while (${oneLine(node.text)})${is}`);
  nested(w, () => walk(w, loop.target, new Set([...stop, node.id])));
  emit(w, `endwhile${exit ? paren(labelOf(exit)) : ''}`);
  if (exit) w.used.add(exit.id);
  if (exit) walk(w, exit.target, stop);
}

function writeIf(w: Writer, node: DiagramNode, out: readonly DiagramEdge[], stop: Set<string>) {
  const join = joinOf(
    w.graph,
    out.map((e) => e.target),
    stop,
  );
  const inner = new Set([...stop, ...(join ? [join] : [])]);
  // En tom gren (direkte til sammenløbet) skrives sidst, så teksten ikke afhænger af pilenes rækkefølge.
  const branches = [...out].sort((a, b) => Number(a.target === join) - Number(b.target === join));
  branches.forEach((edge, i) => {
    w.used.add(edge.id);
    const condition = `(${oneLine(node.text)}) then${paren(labelOf(edge))}`;
    if (i === 0) emit(w, `if ${condition}`);
    else if (i === branches.length - 1) emit(w, `else${paren(labelOf(edge))}`);
    else emit(w, `elseif ${condition}`);
    nested(w, () => walk(w, edge.target, inner));
  });
  emit(w, 'endif');
  if (join && !stop.has(join)) walk(w, join, stop);
}

/** Pilen tilbage fra en beslutning til et tidligere element: repeat-løkken starter her. */
function repeatEnd(w: Writer, id: string) {
  for (const [source, edges] of w.graph.out) {
    if (source === id) continue;
    const node = w.nodes.get(source);
    const back = edges.find((e) => e.target === id && w.graph.back.has(e.id) && !w.used.has(e.id));
    if (back && node && shapeOf(node) === 'decision' && !w.written.has(source)) return back;
  }
  return null;
}

function writeRepeat(w: Writer, first: string, back: DiagramEdge, stop: Set<string>) {
  w.used.add(back.id);
  emit(w, 'repeat');
  nested(w, () => walk(w, first, new Set([...stop, back.source]), true));
  const node = w.nodes.get(back.source);
  if (!node) return;
  w.written.add(node.id);
  switchLane(w, node);
  const exit = (w.graph.out.get(node.id) ?? []).find((e) => e.id !== back.id);
  const not = exit && labelOf(exit) ? ` not${paren(labelOf(exit))}` : '';
  const is = labelOf(back) ? ` is${paren(labelOf(back))}` : '';
  emit(w, `repeat while (${oneLine(node.text)})${is}${not};`);
  if (exit) {
    w.used.add(exit.id);
    walk(w, exit.target, stop);
  }
}

/** Et element og det, der følger efter det. */
function write(w: Writer, node: DiagramNode, stop: Set<string>): void {
  const out = w.graph.out.get(node.id) ?? [];
  if (shapeOf(node) === 'decision') {
    const loop = out.length > 1 ? loopBranch(w, node.id, out) : undefined;
    if (loop) return writeWhile(w, node, loop, stop);
    const forward = out.filter((e) => !w.graph.back.has(e.id));
    if (forward.length > 0) return writeIf(w, node, forward, stop);
  }
  emit(w, statementOf(node));
  const [first] = out;
  if (!first) return roleOf(node) ? undefined : emit(w, 'detach');
  if (w.graph.back.has(first.id)) return;
  w.used.add(first.id);
  walk(w, first.target, stop);
}

/**
 * Skriver forløbet fra `id`, indtil det når et element i `stop`. `skipRepeat` er sat, når `id` selv er
 * begyndelsen på en repeat. En slutfigur skrives igen for hver gren, der ender i den.
 */
function walk(w: Writer, id: string, stop: Set<string>, skipRepeat = false): void {
  if (stop.has(id)) return;
  const node = w.nodes.get(id);
  if (!node || (w.written.has(id) && roleOf(node) !== 'end')) return;
  const back = skipRepeat ? null : repeatEnd(w, id);
  if (back) return writeRepeat(w, id, back, stop);
  w.written.add(id);
  switchLane(w, node);
  write(w, node, stop);
}

/** Pile, der lukker en while-løkke, er skrevet, når beslutningen er. */
function markLoops(w: Writer): void {
  for (const edges of w.graph.out.values())
    for (const e of edges) {
      const head = w.nodes.get(e.target);
      if (w.graph.back.has(e.id) && head && w.written.has(head.id)) w.used.add(e.id);
    }
}

export function writeFlow(doc: DiagramDocument): { lines: string[]; lost: number } {
  const graph = graphOf(doc);
  const lanes = doc.nodes.filter(isLane);
  const w: Writer = {
    graph,
    nodes: new Map(doc.nodes.map((n) => [n.id, n])),
    laneNames: new Map(lanes.map((l) => [l.id, l.text])),
    lines: lanes.map((l) => `|${l.text}|`),
    written: new Set(),
    used: new Set(),
    lane: lanes.at(-1)?.id ?? null,
    depth: 0,
  };
  for (const start of graph.starts) walk(w, start, new Set());
  for (const id of graph.out.keys()) walk(w, id, new Set());
  markLoops(w);
  const flows = doc.edges.filter(isFlow);
  return { lines: w.lines, lost: flows.filter((e) => !w.used.has(e.id)).length };
}
