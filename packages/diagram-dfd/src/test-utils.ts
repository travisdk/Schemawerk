// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type DiagramDocument, type EditorContext } from '@schemawerk/core';
import { addElement, connectFlow } from './commands';
import { DFD_TYPE_ID, EXTERNAL_NODE, PROCESS_NODE, STORE_NODE } from './constants';
import { layoutDfd } from './layout';

const TYPES = { p: PROCESS_NODE, s: STORE_NODE, e: EXTERNAL_NODE } as const;

/** Værdien, eller en fejl i testen hvis den mangler. */
export function found<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler');
  return value;
}

export const emptyDoc = () => createDocument({ id: 'd', diagramType: DFD_TYPE_ID, title: 'T' });

/** Elementerne `[id, art, forælder?]` og strømmene `[id, fra, til, niveau?]`. */
export function build(
  elements: readonly (readonly [string, keyof typeof TYPES, string?])[],
  flows: readonly (readonly [string, string, string, string?])[] = [],
): DiagramDocument {
  let doc = emptyDoc();
  elements.forEach(([id, kind, parent], i) => {
    const at = { x: (i % 3) * 240, y: Math.floor(i / 3) * 200 };
    const options = { id, type: TYPES[kind], parent: parent ?? null, text: id, at };
    doc = addElement(doc, options).command.apply(doc).doc;
  });
  for (const [id, source, target, scope] of flows) {
    const made = connectFlow(doc, source, target, scope ?? null, { id, label: id });
    if (!made) throw new Error(`cannot connect ${source} and ${target}`);
    doc = made.command.apply(doc).doc;
  }
  return doc;
}

export function contextOf(
  doc: DiagramDocument,
  selection: string | null = null,
  scope: string | null = null,
): EditorContext {
  return { doc, layout: layoutDfd(doc, { scope }), selection, scope };
}

/** Et kontekstdiagram med en ekstern enhed og en nedbrudt proces med to delprocesser. */
export const nested = () =>
  build(
    [
      ['sys', 'p'],
      ['kunde', 'e'],
      ['a', 'p', 'sys'],
      ['b', 'p', 'sys'],
      ['lager', 's', 'sys'],
    ],
    [
      ['ind', 'kunde', 'sys'],
      ['ud', 'sys', 'kunde'],
      ['gem', 'a', 'lager'],
      ['læs', 'lager', 'b'],
      ['ind-a', 'port:ind', 'a', 'sys'],
    ],
  );
