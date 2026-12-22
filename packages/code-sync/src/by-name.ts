// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeType } from './model';

/** Navn → type; ved flere typer med samme navn (`Errors.Artist` og `Artist`) vinder den med flest egenskaber. */
export function typesByName(types: readonly CodeType[]): Map<string, CodeType> {
  const score = (t: CodeType) => t.members.filter((m) => m.kind === 'property').length;
  const out = new Map<string, CodeType>();
  for (const t of types) {
    const old = out.get(t.name);
    if (!old || score(t) > score(old)) out.set(t.name, t);
  }
  return out;
}
