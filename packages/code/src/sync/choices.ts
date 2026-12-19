// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeClassChoices } from '@schemawerk/core';

/** Er to sæt valg ens? Rækkefølge og udeladte standardværdier tæller ikke. */
function normalized({
  languages,
  includePrivate,
  foldInherited,
  hideBases,
  idReferences,
  hideForeignKeys,
  filter,
}: CodeClassChoices) {
  const sorted = (list: readonly string[] | undefined) => [...(list ?? [])].sort();
  return JSON.stringify([
    sorted(languages),
    includePrivate,
    foldInherited,
    hideBases === true,
    idReferences ?? 'association',
    hideForeignKeys !== false,
    filter.focus ?? 'domain',
    filter.focus === 'projects' && filter.projects ? sorted(filter.projects) : null,
    sorted(filter.roles),
    sorted(filter.include),
    sorted(filter.exclude),
    filter.around && filter.around.types.length > 0
      ? [sorted(filter.around.types), filter.around.depth]
      : null,
  ]);
}

export const sameChoices = (a: CodeClassChoices, b: CodeClassChoices) =>
  normalized(a) === normalized(b);

/** Valgene for id-referencer og fremmednøgler; udeladt er standarden. */
export const relationChoices = (options: {
  readonly idReferences?: 'association' | 'by-id' | undefined;
  readonly hideForeignKeys?: boolean | undefined;
}) => ({
  idReferences: options.idReferences ?? ('association' as const),
  hideForeignKeys: options.hideForeignKeys !== false,
});
