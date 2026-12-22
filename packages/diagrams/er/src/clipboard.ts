// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setNodeData,
  type Command,
  type DiagramDocument,
  type DiagramFragment,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import { copyElements, pasteElements } from '@schemawerk/diagram-common';
import { ENTITY_NODE } from './constants';
import { attributeJson, attributesOf } from './entity';

/**
 * Fremmednøgler der peger på en relation, som ikke (længere) går til deres
 * entitet, mister koblingen. Det sker fx når en entitet kopieres uden den
 * relation, dens fremmednøgle hører til.
 */
export function unlinkDangling(doc: DiagramDocument, nodeIds: readonly string[]): Command[] {
  const commands: Command[] = [];
  for (const id of nodeIds) {
    const node = doc.nodes.find((n) => n.id === id && n.type === ENTITY_NODE);
    if (!node) continue;
    const incident = new Set(
      doc.edges.filter((e) => e.source === id || e.target === id).map((e) => e.id),
    );
    const attributes = attributesOf(node);
    if (!attributes.some((a) => a.relation && !incident.has(a.relation))) continue;
    const next = attributes.map((a) =>
      a.relation && !incident.has(a.relation) ? { ...a, relation: null, references: null } : a,
    );
    commands.push(setNodeData(id, 'attributes', next.map(attributeJson)));
  }
  return commands;
}

function pasteEr(
  ctx: EditorContext,
  fragment: DiagramFragment,
  offset: Point,
): EditorEffect | null {
  const effect = pasteElements(ctx, fragment, offset);
  if (!effect?.command) return effect;
  const pasted = effect.command.apply(ctx.doc).doc;
  const ids = [effect.select, ...(effect.selectAlso ?? [])].filter((id): id is string => !!id);
  const fixes = unlinkDangling(pasted, ids);
  if (fixes.length === 0) return effect;
  return { ...effect, command: composite(effect.command.label, [effect.command, ...fixes]) };
}

/** Kopiér/indsæt for ER-diagrammer (som de andre frit placerede typer). */
export const erClipboard = { copy: copyElements, paste: pasteEr } as const;
