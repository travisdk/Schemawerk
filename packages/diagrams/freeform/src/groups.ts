// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createId,
  patchNodes,
  type Command,
  type DataPatch,
  type DiagramDocument,
} from '@schemawerk/core';
import { t } from './messages';
import { groupOf, isLocked, isVisible } from './model';

/** Alle medlemmer af de grupper, de givne elementer hører til, sammen med elementerne selv. */
export function expandGroups(doc: DiagramDocument, ids: readonly string[]): string[] {
  const groups = new Set(
    ids.flatMap((id) => {
      const node = doc.nodes.find((n) => n.id === id);
      return node && groupOf(node) ? [groupOf(node) as string] : [];
    }),
  );
  const out = new Set(ids);
  for (const node of doc.nodes)
    if (groupOf(node) && groups.has(groupOf(node) as string)) out.add(node.id);
  return [...out];
}

/** Medlemmerne af den gruppe, et element hører til (tom, hvis det ikke er i en gruppe). */
export function groupMembers(doc: DiagramDocument, id: string): string[] {
  const node = doc.nodes.find((n) => n.id === id);
  const group = node ? groupOf(node) : null;
  return group ? doc.nodes.filter((n) => groupOf(n) === group).map((n) => n.id) : [];
}

/** Samler mindst to elementer (og deres grupper) i én ny gruppe. */
export function group(doc: DiagramDocument, ids: readonly string[]): Command | null {
  const members = expandGroups(doc, ids).filter((id) => {
    const node = doc.nodes.find((n) => n.id === id);
    return node && isVisible(node);
  });
  if (members.length < 2) return null;
  const id = createId('g');
  return patchNodes(new Map(members.map((m) => [m, { group: id }])), t('command.group'));
}

/** Opløser de grupper, elementerne hører til. */
export function ungroup(doc: DiagramDocument, ids: readonly string[]): Command | null {
  const members = expandGroups(doc, ids).filter((id) => {
    const node = doc.nodes.find((n) => n.id === id);
    return node && groupOf(node);
  });
  if (members.length === 0) return null;
  const patches = new Map<string, DataPatch>(members.map((m) => [m, { group: undefined }]));
  return patchNodes(patches, t('command.ungroup'));
}

/** Låser eller låser op (hele grupper ad gangen). null hvis intet ændres. */
export function setLocked(
  doc: DiagramDocument,
  ids: readonly string[],
  locked: boolean,
): Command | null {
  const wanted = expandGroups(doc, ids).filter((id) => {
    const node = doc.nodes.find((n) => n.id === id);
    return node && isVisible(node) && isLocked(node) !== locked;
  });
  if (wanted.length === 0) return null;
  const patches = new Map<string, DataPatch>(
    wanted.map((m) => [m, { locked: locked || undefined }]),
  );
  return patchNodes(patches, t(locked ? 'command.lock' : 'command.unlock'));
}

/** Kan elementet flyttes, skaleres og slettes? Låste elementer kan ikke. */
export const isFree = (doc: DiagramDocument, id: string): boolean => {
  const node = doc.nodes.find((n) => n.id === id);
  return !node || !isLocked(node);
};
