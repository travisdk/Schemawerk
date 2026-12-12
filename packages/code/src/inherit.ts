// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ancestors, substitute } from './efcore-env';
import { isPrivate, type CodeMember, type CodeType } from './model';

/** Nedarvede medlemmer i egne baseklasser, med de generiske parametre sat ind (`TId` → `ArtistId`). */

type ByName = ReadonlyMap<string, CodeType>;

export const substituted = (m: CodeMember, map: ReadonlyMap<string, string>): CodeMember => ({
  ...m,
  type: substitute(m.type, map),
  params: m.params.map((p) => ({ ...p, type: substitute(p.type, map) })),
});

/** Object-metoderne siger intet om modellen og gentages ikke i hver afledt klasse. */
const PLUMBING = new Set(['Equals', 'GetHashCode', 'ToString']);

const inheritable = (m: CodeMember) =>
  !m.isStatic &&
  !isPrivate(m.visibility) &&
  m.kind !== 'constructor' &&
  !(m.kind === 'method' && (PLUMBING.has(m.name) || m.name.startsWith('operator')));

/** Typens egne medlemmer efterfulgt af dem den arver fra baseklasserne op til `stop`; egne skygger. */
export function allMembers(
  type: CodeType,
  byName: ByName,
  stop: (base: CodeType) => boolean = () => false,
): CodeMember[] {
  const out = [...type.members];
  const seen = new Set(out.map((m) => m.name));
  for (const base of ancestors(type, { byName })) {
    if (stop(base.type)) break;
    const added = base.type.members.filter((m) => inheritable(m) && !seen.has(m.name));
    out.push(...added.map((m) => substituted(m, base.map)));
    for (const m of added) seen.add(m.name);
  }
  return out;
}

export const baseClasses = (type: CodeType, byName: ByName): CodeType[] =>
  ancestors(type, { byName }).map((a) => a.type);

/** Ligger de to typer i samme arvekæde? */
export const sameLineage = (a: CodeType, b: CodeType, byName: ByName) =>
  a === b || baseClasses(a, byName).includes(b) || baseClasses(b, byName).includes(a);
