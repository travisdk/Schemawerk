// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createId, insertNode, type Command } from '@schemawerk/core';
import { FRAGMENT_NODE, FRAGMENT_OPERATORS } from './constants';
import { t } from './messages';
import type { SequenceStructure } from './structure';

/** Rammer på øverste niveau uden beskeder: de ligger nederst, til beskeder flyttes ind. */
export function emptyFrames(s: SequenceStructure): string[] {
  return s.fragments
    .filter((f) => !s.fragmentRows.get(f.id)?.length && (s.parentOf.get(f.id) ?? null) === null)
    .map((f) => f.id);
}

/** En tom ramme nederst i diagrammet (når ingen besked er valgt at ramme ind). */
export function insertEmptyFragment(
  operator: string,
  options: { readonly id?: string } = {},
): { command: Command; fragmentId: string } | null {
  if (!FRAGMENT_OPERATORS[operator]) return null;
  const fragmentId = options.id ?? createId('n');
  const node = { id: fragmentId, type: FRAGMENT_NODE, text: '', data: { operator } };
  return { command: insertNode(node, undefined, t('command.newFrame')), fragmentId };
}
