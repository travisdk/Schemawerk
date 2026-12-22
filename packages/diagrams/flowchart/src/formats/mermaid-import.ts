// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportResult } from '@schemawerk/core';
import { COLOR_IDS, colorPaint, readMermaid } from '@schemawerk/diagram-common';
import { t } from '../messages';
import { buildDocument, Flow } from './build';
import { readLink, readNode, readText, type NodeToken } from './mermaid-scan';

interface State {
  readonly flow: Flow;
  /** Subgraphs der er åbne; kun den yderste bliver en bane. */
  readonly open: string[];
}

const DIRECTIONS: Record<string, 'down' | 'right'> = {
  TD: 'down',
  TB: 'down',
  BT: 'down',
  LR: 'right',
  RL: 'right',
};

function header(state: State, line: string): void {
  const m = /^(?:flowchart|graph)(?:-elk)?\s+([A-Z]{2})\b/.exec(line);
  const code = m?.[1] ?? 'TD';
  state.flow.direction = DIRECTIONS[code] ?? 'down';
  if (code === 'BT') state.flow.warn(t('warning.bottomToTop'));
  if (code === 'RL') state.flow.warn(t('warning.rightToLeft'));
}

function openSubgraph(state: State, rest: string): void {
  const m = /^([\p{L}\p{N}_-]+)?\s*(?:\[(.*)\])?$/u.exec(rest.trim());
  const key = m?.[1] ?? rest.trim();
  const name = readText(m?.[2] ?? m?.[1] ?? rest);
  if (state.open.length > 0) state.flow.warn(t('warning.nestedGroup'));
  else state.flow.lanes.set(key, name || t('default.lane'));
  state.open.push(key);
}

/** Melder et element ind: form og tekst fra det sted, der angiver dem, bane fra den yderste subgraph. */
function define(state: State, token: NodeToken): string {
  const { flow } = state;
  const lane = state.open[0] ?? null;
  const found = flow.nodes.get(token.ref);
  const node = found ?? { shape: 'process' as const, text: token.ref, lane };
  if (token.shape) node.shape = token.shape;
  if (token.role) node.role = token.role;
  if (token.text !== undefined) node.text = token.text;
  else if (token.role) node.text = t(`default.${token.role}`);
  if (lane && !node.lane) node.lane = lane;
  if (token.unknown) flow.warn(t('warning.unknownShape', { shape: token.unknown }));
  flow.nodes.set(token.ref, node);
  return token.ref;
}

/** `a & b` giver flere elementer i samme led. */
function group(state: State, line: string, from: number): { refs: string[]; end: number } | null {
  const refs: string[] = [];
  let at = from;
  for (;;) {
    const token = readNode(line, at);
    if (!token) return null;
    refs.push(define(state, token));
    const and = /^\s*&/.exec(line.slice(token.end));
    if (!and) return { refs, end: token.end };
    at = token.end + and[0].length;
  }
}

function connections(state: State, line: string): boolean {
  let previous = group(state, line, 0);
  if (!previous) return false;
  for (;;) {
    const link = readLink(line, previous.end);
    if (!link) break;
    const next = group(state, line, link.end);
    if (!next) return false;
    if (link.restyled) state.flow.warn(t('warning.arrowStyle'));
    for (const source of previous.refs)
      for (const target of next.refs) state.flow.edges.push({ source, target, label: link.label });
    previous = next;
  }
  return /^\s*$/.test(line.slice(previous.end));
}

function colour(state: State, line: string): void {
  const m = /^style\s+(\S+)\s+(.*)$/.exec(line);
  const node = state.flow.nodes.get(m?.[1] ?? '');
  const stroke = /stroke:\s*(#[0-9a-f]{6})/i.exec(m?.[2] ?? '')?.[1]?.toLowerCase();
  const color = COLOR_IDS.find((id) => colorPaint(id, 'light').line === stroke);
  if (node && color) node.color = color;
  else state.flow.warn(t('warning.style'));
}

function statement(state: State, line: string): void {
  if (/^(flowchart|graph)\b/.test(line)) return header(state, line);
  if (/^subgraph\b/.test(line)) return openSubgraph(state, line.slice('subgraph'.length));
  if (line === 'end') return void state.open.pop();
  if (/^direction\s/.test(line)) return;
  if (/^style\s/.test(line)) return colour(state, line);
  if (/^(classDef|class|linkStyle|click|accTitle|accDescr)\b/.test(line))
    return state.flow.warn(t('warning.style'));
  if (!connections(state, line)) state.flow.warn(t('warning.line', { line }));
}

/** Deler teksten i sætninger: linjer og semikolon uden for anførselstegn. */
const statements = (lines: readonly string[]): string[] =>
  lines.flatMap((line) =>
    (line.match(/(?:"[^"]*"|#\d+;|#quot;|[^;"])+/g) ?? []).map((s) => s.trim()).filter(Boolean),
  );

export function fromMermaidFlowchart(text: string): ImportResult {
  const first = /^\s*(?:---[\s\S]*?---\s*)?(?:%%[^\n]*\n\s*)*(flowchart|graph)\b[^\n]*/.exec(text);
  if (!first) throw new Error(t('error.notFlowchart'));
  const { title, lines } = readMermaid(text, /^$/);
  const state: State = { flow: new Flow(), open: [] };
  state.flow.title = title;
  for (const line of statements(lines)) statement(state, line);
  if (state.flow.nodes.size === 0) throw new Error(t('error.empty'));
  return { document: buildDocument(state.flow), warnings: [...state.flow.warnings] };
}
