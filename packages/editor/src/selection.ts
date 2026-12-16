// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  existsIn,
  type DiagramDocument,
  type EditorEffect,
  type LayoutResult,
} from '@schemawerk/core';
import type { EditorDiagramType } from './types';

/** De markerede elementer (ét eller flere). */
export function selectedIds(state: {
  readonly selection: string | null;
  readonly multi: readonly string[];
}): readonly string[] {
  if (state.multi.length > 0) return state.multi;
  return state.selection ? [state.selection] : [];
}

/** Markeringen hvis den stadig findes i dokumentet; ellers diagramtypens standard. */
export function validSelection(
  type: EditorDiagramType,
  doc: DiagramDocument,
  wanted: string | null | undefined,
  scope: string | null = null,
): string | null {
  if (wanted && (doc.nodes.some((n) => n.id === wanted) || doc.edges.some((e) => e.id === wanted)))
    return wanted;
  const fallback = type.defaultSelection(doc);
  // Et element på et andet niveau må ikke markeres usynligt.
  const hidden = type.levels && fallback && type.levels.scopeOf(doc, fallback) !== scope;
  return hidden ? null : fallback;
}

/** Alt der kan markeres med «markér alt»: i diagrammer med niveauer kun det viste. */
export function allNodeIds(state: {
  readonly type: EditorDiagramType;
  readonly doc: DiagramDocument;
  readonly layout: LayoutResult;
}): string[] {
  const ids = state.doc.nodes.map((n) => n.id);
  return state.type.levels ? ids.filter((id) => state.layout.nodes.has(id)) : ids;
}

/**
 * Markeringen efter en effekt. En ny markering fra effekten erstatter en flervalgsmarkering;
 * ellers fjernes elementer der ikke længere findes. `selection` er den primære.
 */
export function nextSelection(
  prev: { readonly doc: DiagramDocument; readonly multi: readonly string[] },
  doc: DiagramDocument,
  effect: EditorEffect,
  selection: string | null,
): { selection: string | null; multi: readonly string[] } {
  let multi: readonly string[];
  if (effect.edit) multi = [];
  else if (effect.select !== undefined)
    multi = effect.select && effect.selectAlso?.length ? [effect.select, ...effect.selectAlso] : [];
  else multi = doc === prev.doc ? prev.multi : prev.multi.filter((id) => existsIn(doc, id));
  if (multi.length < 2) multi = [];
  const primary =
    multi.length > 0 && selection && !multi.includes(selection) ? (multi[0] ?? null) : selection;
  return { selection: primary, multi };
}
