// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  amendLast,
  execute,
  type Command,
  type HistoryEntry,
  type HistoryStep,
} from '@schemawerk/core';
import type { EditorState } from './store-types';

/** Nøglen et fortryd-trin må udvides med; kun trin lavet med en nøgle står her. */
const mergeKeys = new WeakMap<HistoryEntry, string>();

/**
 * Udfører en kommando med historik. Har den samme nøgle som det seneste trin, lægges de sammen, så
 * fx indtastning i ét felt er ét fortryd-trin. Et fortrudt eller gentaget trin udvides ikke.
 */
export function runCommand(
  state: Pick<EditorState, 'doc' | 'history' | 'selection' | 'scope'>,
  command: Command,
  selectionAfter: string | null,
  merge?: string,
): HistoryStep {
  const meta = { selectionBefore: state.selection, selectionAfter, scope: state.scope };
  const last = state.history.past.at(-1);
  const step =
    merge !== undefined && last && mergeKeys.get(last) === merge
      ? amendLast(state.doc, state.history, command, meta)
      : execute(state.doc, state.history, command, meta);
  const entry = step.history.past.at(-1);
  if (merge !== undefined && entry) mergeKeys.set(entry, merge);
  return step;
}
