// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// if/elseif/else/endif, while/endwhile og repeat/repeat while.
import { t } from '../messages';
import { addNode, type Frame, type State } from './plantuml-state';

const top = <K extends Frame['kind']>(state: State, kind: K) => {
  const frame = state.frames.at(-1);
  return frame?.kind === kind ? (frame as Extract<Frame, { kind: K }>) : null;
};

const unbalanced = (state: State, line: string) => state.flow.warn(t('warning.line', { line }));

function ifStart(state: State, condition: string, label: string): void {
  const decision = addNode(state, 'decision', condition);
  state.frames.push({ kind: 'if', decision, ends: [], hasElse: false, otherwise: '' });
  state.open = [{ ref: decision, label }];
}

function elseIf(state: State, line: string, condition: string, label: string): void {
  const frame = top(state, 'if');
  if (!frame) return unbalanced(state, line);
  frame.ends.push(...state.open);
  state.open = [{ ref: frame.decision, label: frame.otherwise }];
  frame.decision = addNode(state, 'decision', condition);
  state.open = [{ ref: frame.decision, label }];
}

function otherwise(state: State, line: string, label: string): void {
  const frame = top(state, 'if');
  if (!frame) return unbalanced(state, line);
  frame.ends.push(...state.open);
  frame.hasElse = true;
  state.open = [{ ref: frame.decision, label }];
}

function endIf(state: State, line: string): void {
  const frame = top(state, 'if');
  if (!frame) return unbalanced(state, line);
  state.frames.pop();
  const ends = [...frame.ends, ...state.open];
  if (!frame.hasElse) ends.push({ ref: frame.decision, label: frame.otherwise });
  state.open = ends;
}

function whileStart(state: State, condition: string, label: string): void {
  const decision = addNode(state, 'decision', condition);
  state.frames.push({ kind: 'while', decision });
  state.open = [{ ref: decision, label }];
}

function endWhile(state: State, line: string, label: string): void {
  const frame = top(state, 'while');
  if (!frame) return unbalanced(state, line);
  state.frames.pop();
  for (const end of state.open)
    state.flow.edges.push({ source: end.ref, target: frame.decision, label: end.label });
  state.open = [{ ref: frame.decision, label }];
}

function repeatWhile(state: State, line: string, rest: string): void {
  const frame = top(state, 'repeat');
  if (!frame?.first) return unbalanced(state, line);
  state.frames.pop();
  const m = /^\((.*?)\)(?:\s+is\s+\((.*?)\))?(?:\s+not\s+\((.*?)\))?;?$/.exec(rest);
  const decision = addNode(state, 'decision', m?.[1] ?? '');
  state.flow.edges.push({ source: decision, target: frame.first, label: m?.[2] ?? '' });
  state.open = [{ ref: decision, label: m?.[3] ?? '' }];
}

const BLOCKS: readonly (readonly [RegExp, (s: State, m: RegExpExecArray) => void])[] = [
  [/^if\s*\((.*)\)\s*then\s*(?:\((.*)\))?$/, (s, m) => ifStart(s, m[1] ?? '', m[2] ?? '')],
  [
    /^else\s*if\s*\((.*?)\)\s*then\s*(?:\((.*)\))?$/,
    (s, m) => elseIf(s, m[0], m[1] ?? '', m[2] ?? ''),
  ],
  [/^else\s*(?:\((.*)\))?$/, (s, m) => otherwise(s, m[0], m[1] ?? '')],
  [/^end\s*if$/, (s, m) => endIf(s, m[0])],
  [/^while\s*\((.*?)\)(?:\s*is\s*\((.*)\))?$/, (s, m) => whileStart(s, m[1] ?? '', m[2] ?? '')],
  [/^end\s*while\s*(?:\((.*)\))?$/, (s, m) => endWhile(s, m[0], m[1] ?? '')],
  [/^repeat$/, (s) => void s.frames.push({ kind: 'repeat', first: null })],
  [/^repeat\s*while\s*(.*)$/, (s, m) => repeatWhile(s, m[0], m[1] ?? '')],
];

/** Udfører en blok-sætning; false, når linjen ikke er en blok. */
export function blockStatement(state: State, line: string): boolean {
  for (const [pattern, run] of BLOCKS) {
    const m = pattern.exec(line);
    if (!m) continue;
    run(state, m);
    return true;
  }
  return false;
}
