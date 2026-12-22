// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// PlantUML activity (ny syntaks): start, stop, :handling;, if/else, while, repeat og |baner|.
import type { ImportResult } from '@schemawerk/core';
import { COLOR_IDS, colorPaint } from '@schemawerk/diagram-common';
import { t } from '../messages';
import { buildDocument } from './build';
import { blockStatement } from './plantuml-blocks';
import { addNode, createState, link, type State } from './plantuml-state';
import { ENDINGS } from './plantuml-shapes';

/** `:tekst;` over en eller flere linjer; farven `#e4f4f2:` kan stå foran. */
function action(state: State, text: string): void {
  const m = /^(?:#([0-9a-fA-F]{6}|\w+))?:([\s\S]*)([;|<>/\]}])$/.exec(text);
  if (!m) return state.flow.warn(t('warning.line', { line: text }));
  const [, fill, body = '', end = ';'] = m;
  const ref = addNode(state, ENDINGS[end] ?? 'process', body.replace(/\\n/g, '\n').trim());
  const node = state.flow.nodes.get(ref);
  const color = COLOR_IDS.find((id) => colorPaint(id, 'light').fill === `#${fill?.toLowerCase()}`);
  if (node && color) node.color = color;
  else if (fill) state.flow.warn(t('warning.style'));
}

function terminal(state: State, role: 'start' | 'end'): void {
  // Flere `stop` i samme bane er den samme slutfigur.
  const existing =
    role === 'end'
      ? [...state.flow.nodes].find(([, n]) => n.role === 'end' && n.lane === state.lane)
      : undefined;
  if (existing) link(state, existing[0]);
  else addNode(state, 'terminator', t(`default.${role}`), role);
  if (role === 'end') state.open = [];
}

/** Banen skiftes til `navn`; banen oprettes, første gang den nævnes. */
function lane(state: State, raw: string): void {
  const name = raw.replace(/^#[^|]*\|/, '').trim();
  if (!state.flow.lanes.has(name)) state.flow.lanes.set(name, name);
  state.lane = name;
}

const IGNORED = /^(skinparam|!|hide|show|scale|'|\/')/;
const UNSUPPORTED =
  /^(fork|end fork|split|end split|partition|switch|case|endswitch|group|end group|detach|kill|break|floating note|note|end note|legend|endlegend)\b/;

/** Sætninger uden blok og handling: titel, start, stop, bane og tekst på næste pil. */
const SIMPLE: readonly (readonly [RegExp, (state: State, value: string) => void])[] = [
  [/^title\s+(.+)$/, (s, v) => void (s.flow.title = v)],
  [/^start$/, (s) => terminal(s, 'start')],
  [/^(?:stop|end)$/, (s) => terminal(s, 'end')],
  [/^\|(.+)\|$/, (s, v) => lane(s, v)],
  [/^-(?:\[[^\]]*\])?>\s*(.*?);?$/, (s, v) => void (s.arrowLabel = v)],
];

function simple(state: State, line: string): boolean {
  for (const [pattern, run] of SIMPLE) {
    const m = pattern.exec(line);
    if (!m) continue;
    run(state, m[1] ?? '');
    return true;
  }
  return false;
}

function statement(state: State, line: string): void {
  if (/^@(start|end)uml/.test(line) || IGNORED.test(line)) return;
  if (simple(state, line) || blockStatement(state, line)) return;
  if (/^(#\w+)?:/.test(line)) return action(state, line);
  const unsupported = UNSUPPORTED.exec(line);
  state.flow.warn(
    unsupported
      ? t('warning.construct', { name: unsupported[1] ?? '' })
      : t('warning.line', { line }),
  );
}

/** PlantUML har ingen elementer uden bane: det der står før den første bane, hører til den. */
function adoptLaneless(state: State): void {
  const [first] = state.flow.lanes.keys();
  if (first === undefined) return;
  for (const node of state.flow.nodes.values()) node.lane ??= first;
}

/** Samler flerlinjede handlinger og springer over noter, der ikke understøttes. */
function joined(text: string): string[] {
  const out: string[] = [];
  let open: string | null = null;
  let note = false;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (note) {
      if (/^end ?note$/.test(line)) note = false;
      continue;
    }
    if (open !== null) {
      open += `\n${line}`;
      if (/[;|<>/\]}]$/.test(line)) {
        out.push(open);
        open = null;
      }
      continue;
    }
    if (!line) continue;
    if (/^(floating )?note\b/.test(line)) {
      out.push(line);
      note = !/:/.test(line);
    } else if (/^(#\w+)?:/.test(line) && !/[;|<>/\]}]$/.test(line)) open = line;
    else out.push(line);
  }
  if (open !== null) out.push(`${open};`);
  return out;
}

export function fromPlantUmlFlowchart(text: string): ImportResult {
  const lines = joined(text);
  if (!lines.some((l) => /^(start|stop|:|if\s*\(|while\s*\(|repeat$|@startuml|\|)/.test(l)))
    throw new Error(t('error.notPlantUml'));
  const state = createState();
  for (const line of lines) statement(state, line);
  link(state);
  adoptLaneless(state);
  if (state.flow.nodes.size === 0) throw new Error(t('error.empty'));
  return { document: buildDocument(state.flow), warnings: [...state.flow.warnings] };
}
