// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite, type Command } from './commands';
import type { DiagramDocument } from './model';

/** Ekstra tilstand der gemmes med hvert trin, fx markering før og efter. */
export interface HistoryMeta {
  readonly selectionBefore?: string | null;
  readonly selectionAfter?: string | null;
  /** Det underdiagram ændringen blev lavet i, så fortryd viser det. */
  readonly scope?: string | null;
}

export interface HistoryEntry {
  readonly label: string;
  /** Kommandoen der skal anvendes for at gå dette trin (tilbage eller frem). */
  readonly command: Command;
  readonly meta: HistoryMeta;
}

export interface History {
  readonly past: readonly HistoryEntry[];
  readonly future: readonly HistoryEntry[];
  readonly limit: number;
}

export interface HistoryStep {
  readonly doc: DiagramDocument;
  readonly history: History;
  readonly entry: HistoryEntry;
}

export function createHistory(limit = 500): History {
  return { past: [], future: [], limit };
}

export function canUndo(history: History): boolean {
  return history.past.length > 0;
}

export function canRedo(history: History): boolean {
  return history.future.length > 0;
}

/** Udfører en kommando og lægger dens inverse på undo-stakken. Redo-stakken ryddes. */
export function execute(
  doc: DiagramDocument,
  history: History,
  command: Command,
  meta: HistoryMeta = {},
): HistoryStep {
  const result = command.apply(doc);
  const entry: HistoryEntry = { label: command.label, command: result.inverse, meta };
  const past = [...history.past, entry];
  if (past.length > history.limit) past.splice(0, past.length - history.limit);
  return { doc: result.doc, history: { ...history, past, future: [] }, entry };
}

/**
 * Udfører en kommando og slår den sammen med det seneste trin, så de fortrydes
 * som ét. Bruges fx når en netop oprettet node får sin første tekst.
 */
export function amendLast(
  doc: DiagramDocument,
  history: History,
  command: Command,
  meta: HistoryMeta = {},
): HistoryStep {
  const last = history.past[history.past.length - 1];
  if (!last) return execute(doc, history, command, meta);
  const result = command.apply(doc);
  const entry: HistoryEntry = {
    label: last.label,
    command: composite(last.label, [result.inverse, last.command]),
    meta: { ...last.meta, ...meta, selectionBefore: last.meta.selectionBefore },
  };
  return {
    doc: result.doc,
    history: { ...history, past: [...history.past.slice(0, -1), entry], future: [] },
    entry,
  };
}

export function undo(doc: DiagramDocument, history: History): HistoryStep | null {
  const entry = history.past[history.past.length - 1];
  if (!entry) return null;
  const result = entry.command.apply(doc);
  const redoEntry: HistoryEntry = { label: entry.label, command: result.inverse, meta: entry.meta };
  return {
    doc: result.doc,
    history: {
      ...history,
      past: history.past.slice(0, -1),
      future: [...history.future, redoEntry],
    },
    entry,
  };
}

export function redo(doc: DiagramDocument, history: History): HistoryStep | null {
  const entry = history.future[history.future.length - 1];
  if (!entry) return null;
  const result = entry.command.apply(doc);
  const undoEntry: HistoryEntry = { label: entry.label, command: result.inverse, meta: entry.meta };
  return {
    doc: result.doc,
    history: {
      ...history,
      past: [...history.past, undoEntry],
      future: history.future.slice(0, -1),
    },
    entry,
  };
}

/** Fjerner det seneste trin uden at gemme det til redo (bruges når en ny node annulleres). */
export function discardLast(doc: DiagramDocument, history: History): HistoryStep | null {
  const step = undo(doc, history);
  if (!step) return null;
  return { ...step, history: { ...step.history, future: history.future } };
}
