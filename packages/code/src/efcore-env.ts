// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EntityConfig } from './efcore-config';
import type { CodeMember, CodeType } from './model';
import type { StrongIds } from './strong-ids';
import { parseTypeExpr } from './type-text';

/** Det en EF Core-import arbejder på: typerne, enums, nullable-kontekst og advarsler. */
export interface Env {
  readonly byName: ReadonlyMap<string, CodeType>;
  /** Enum-navn → underliggende type (`int` hvis intet er angivet). */
  readonly enums: ReadonlyMap<string, string>;
  /** Enums og structs: typer der aldrig er null uden `?`. */
  readonly values: ReadonlySet<string>;
  /** Er nullable reference types slået til for typen? Afgør om `string` uden `?` er påkrævet. */
  readonly nullable: (type: CodeType) => boolean;
  /** Stærkt typede id'er: typens navn → den omsluttede type og entiteten. */
  readonly ids: StrongIds;
  readonly warn: (s: string) => void;
}

/** En egenskab eller et felt i en entitet, med typen efter generiske parametre er indsat. */
export interface Slot {
  readonly name: string;
  readonly type: string;
  readonly member: CodeMember;
  readonly owner: CodeType;
}

export interface EntityInfo {
  readonly name: string;
  readonly type: CodeType;
  readonly config: EntityConfig;
  parent: EntityInfo | null;
  readonly children: EntityInfo[];
  /** Egne medlemmer og medlemmer fra baseklasser der ikke selv er entiteter. */
  slots: Map<string, Slot>;
  /** Primærnøglens egenskaber (en afledt type deler rodens nøgle). */
  keys: string[];
  table: string;
}

/** Erstatter generiske parametre (`TId`) med de faktiske typer i en typetekst. */
export function substitute(type: string, map: ReadonlyMap<string, string>): string {
  let out = type;
  for (const [param, actual] of map) out = out.replace(new RegExp(`\\b${param}\\b`, 'g'), actual);
  return out;
}

const bareParam = (p: string) => p.replace(/^(in|out)\s+/, '').trim();

interface Ancestor {
  readonly type: CodeType;
  readonly map: ReadonlyMap<string, string>;
}

/** Baseklasserne (nærmeste først) med deres generiske parametre bundet til de faktiske typer. */
export function ancestors(
  type: CodeType,
  env: Pick<Env, 'byName'>,
  map = new Map<string, string>(),
): Ancestor[] {
  const out: Ancestor[] = [];
  for (const b of type.bases) {
    const expr = parseTypeExpr(substitute(b, map));
    const base = env.byName.get(expr.name);
    if (!base || base === type || (base.kind !== 'class' && base.kind !== 'record')) continue;
    const bound = new Map(
      base.typeParams.map((p, i) => [bareParam(p), expr.args[i]?.text ?? 'object']),
    );
    out.push({ type: base, map: bound }, ...ancestors(base, env, bound));
  }
  return out;
}

/** Egenskaber og felter fra typen og dens baseklasser; en nærmere type skygger en fjernere. */
export function slotsOf(type: CodeType, env: Env, stopAt: ReadonlySet<string>): Map<string, Slot> {
  const slots = new Map<string, Slot>();
  const add = (t: CodeType, map: ReadonlyMap<string, string>) => {
    for (const m of t.members) {
      if ((m.kind !== 'property' && m.kind !== 'field') || m.isStatic || slots.has(m.name))
        continue;
      slots.set(m.name, { name: m.name, type: substitute(m.type, map), member: m, owner: t });
    }
  };
  add(type, new Map());
  for (const a of ancestors(type, env)) {
    if (stopAt.has(a.type.name)) break;
    add(a.type, a.map);
  }
  return slots;
}
