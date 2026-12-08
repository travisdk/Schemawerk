// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { JoinConfig, RelationConfig } from './efcore-config';
import type { EntityInfo, Slot } from './efcore-env';
import { targetOf } from './efcore-entities';
import { classify } from './efcore-columns';
import type { Shared } from './efcore-tables';
import { attr } from './efcore-types';

export interface Nav {
  readonly name: string;
  readonly target: EntityInfo;
  readonly collection: boolean;
  readonly slot: Slot | null;
}

export interface Link {
  readonly dependent: EntityInfo;
  readonly principal: EntityInfo;
  readonly fk: string[];
  readonly principalKey: string[];
  readonly oneToOne: boolean;
  readonly required: boolean | null;
  readonly onDelete: string | null;
  /** Navigationen på den afhængige side (tom hvis der ingen er). */
  readonly nav: string;
}

export interface ManyToMany {
  readonly left: EntityInfo;
  readonly right: EntityInfo;
  readonly leftNav: string;
  readonly rightNav: string;
  readonly join: JoinConfig | null;
}

type NavMap = Map<string, Nav>;

/** Navigationerne i en entitet, også dem der kun findes som privat felt og er sat op med HasMany/HasOne. */
function navigations(e: EntityInfo, shared: Shared): NavMap {
  const navs: NavMap = new Map();
  const parts = classify(e.slots, e.config, new Set(shared.entities.keys()), shared.embedded);
  const add = (slot: Slot, typeName?: string) => {
    const t = targetOf(slot.type);
    const target = shared.entities.get(typeName ?? t.name);
    if (target) navs.set(slot.name, { name: slot.name, target, collection: t.collection, slot });
  };
  for (const s of parts.navs) add(s);
  for (const r of e.config.relations) {
    const slot = e.slots.get(r.nav);
    if (slot && !navs.has(r.nav)) add(slot, r.navType ?? undefined);
  }
  return navs;
}

/** FK-egenskaber: `[ForeignKey]`, eller konventionen NavnId / PrincipalId / NavnNøgle. */
export function conventionalFk(
  dep: EntityInfo,
  nav: string,
  principal: EntityInfo,
  scalars: ReadonlySet<string>,
): string[] {
  const navSlot = dep.slots.get(nav);
  const onNav = navSlot ? attr(navSlot.member, 'ForeignKey')?.args : undefined;
  if (onNav?.length) return [...onNav];
  const named = [...dep.slots.values()].find(
    (s) => attr(s.member, 'ForeignKey')?.args[0] === nav && nav !== '',
  );
  if (named) return [named.name];
  const pk = principal.keys[0] ?? 'Id';
  const wanted = [
    ...(nav ? [`${nav}Id`, `${nav}${pk}`] : []),
    `${principal.name}Id`,
    `${principal.name}${pk}`,
  ].map((s) => s.toLowerCase());
  const found = [...scalars].find((p) => wanted.includes(p.toLowerCase()));
  return found ? [found] : [];
}

/** Egenskaberne i en entitet der kan være fremmednøgler (de skalare). */
const scalarNames = (e: EntityInfo, shared: Shared) =>
  new Set(
    classify(e.slots, e.config, new Set(shared.entities.keys()), shared.embedded).scalars.map(
      (s) => s.name,
    ),
  );

const shadowName = (nav: string, principal: EntityInfo) =>
  `${nav || principal.name}${principal.keys[0] ?? 'Id'}`;

interface State {
  readonly shared: Shared;
  readonly navs: Map<EntityInfo, NavMap>;
  readonly covered: Set<string>;
  readonly links: Link[];
  readonly manyToMany: ManyToMany[];
}

const keyOf = (e: EntityInfo, n: string) => `${e.name}.${n}`;
const cover = (st: State, e: EntityInfo, n: string) => n && st.covered.add(keyOf(e, n));
const done = (st: State, e: EntityInfo, n: string) => st.covered.has(keyOf(e, n));

/** FK-egenskaberne: konventionen, ellers en skygge-egenskab. */
function fkOf(st: State, dep: EntityInfo, nav: string, principal: EntityInfo): string[] {
  const found = conventionalFk(dep, nav, principal, scalarNames(dep, st.shared));
  return found.length ? found : [shadowName(nav, principal)];
}

/** Alle relationer: først de eksplicit konfigurerede, så konventionerne for de navigationer der er tilbage. */
export function findLinks(
  shared: Shared,
  warnings: string[],
): { links: Link[]; manyToMany: ManyToMany[] } {
  const st: State = {
    shared,
    navs: new Map([...shared.entities.values()].map((e) => [e, navigations(e, shared)])),
    covered: new Set(),
    links: [],
    manyToMany: [],
  };
  for (const e of shared.entities.values()) fluentLinks(st, e, warnings);
  for (const e of shared.entities.values())
    for (const nav of st.navs.get(e)?.values() ?? [])
      if (!done(st, e, nav.name)) conventionLink(st, e, nav);
  return { links: st.links, manyToMany: st.manyToMany };
}

function fluentLinks(st: State, e: EntityInfo, warnings: string[]): void {
  for (const r of e.config.relations) {
    const target = targetOfRelation(r, st.navs.get(e), st.shared);
    if (!target) {
      warnings.push(`Skipped relationship ${e.name}.${r.nav}: the related entity is unknown.`);
      continue;
    }
    cover(st, e, r.nav);
    cover(st, target, r.inverse);
    if (r.start === 'HasMany' && r.end === 'WithMany')
      st.manyToMany.push({
        left: e,
        right: target,
        leftNav: r.nav,
        rightNav: r.inverse,
        join: r.join,
      });
    else st.links.push(fluentLink(e, target, r, (d, n, p) => fkOf(st, d, n, p)));
  }
}

/** Én navigation uden fluent-konfiguration: parres med sin modsatte navigation og bliver en relation. */
function conventionLink(st: State, e: EntityInfo, nav: Nav): void {
  const other = nav.target;
  const inverse = inverseOf(e, nav, other, st.navs.get(other) ?? new Map(), (x, n) =>
    done(st, x, n),
  );
  cover(st, e, nav.name);
  if (inverse) cover(st, other, inverse.name);
  if (nav.collection && inverse?.collection) {
    st.manyToMany.push({
      left: e,
      right: other,
      leftNav: nav.name,
      rightNav: inverse.name,
      join: null,
    });
  } else if (nav.collection) {
    const depNav = inverse?.name ?? e.name;
    st.links.push(link(other, e, fkOf(st, other, depNav, e), false, inverse?.name ?? ''));
  } else if (inverse && !inverse.collection) {
    st.links.push(oneToOneLink(st, e, nav, other, inverse));
  } else {
    st.links.push(link(e, other, fkOf(st, e, nav.name, other), false, nav.name));
  }
}

/** 1:1 uden fluent API: den side der har en FK-egenskab efter konventionen er den afhængige. */
function oneToOneLink(st: State, e: EntityInfo, nav: Nav, other: EntityInfo, inverse: Nav): Link {
  const here = conventionalFk(e, nav.name, other, scalarNames(e, st.shared));
  const there = here.length
    ? []
    : conventionalFk(other, inverse.name, e, scalarNames(other, st.shared));
  const flip = there.length > 0;
  const fk = flip ? there : here.length ? here : [shadowName(nav.name, other)];
  return link(flip ? other : e, flip ? e : other, fk, true, flip ? inverse.name : nav.name);
}

function link(
  dependent: EntityInfo,
  principal: EntityInfo,
  fk: string[],
  oneToOne: boolean,
  nav: string,
): Link {
  return {
    dependent,
    principal,
    fk,
    principalKey: [],
    oneToOne,
    required: null,
    onDelete: null,
    nav,
  };
}

/** Typen en konfigureret relation peger på: typeargumentet, navigationens type eller feltets type. */
function targetOfRelation(
  r: RelationConfig,
  navs: NavMap | undefined,
  shared: Shared,
): EntityInfo | null {
  const byNav = navs?.get(r.nav)?.target;
  if (byNav) return byNav;
  return r.navType ? (shared.entities.get(r.navType.split('.').pop() ?? '') ?? null) : null;
}

/** Navigationen på den anden side: `[InverseProperty]`, ellers den eneste ubrugte der peger tilbage. */
function inverseOf(
  e: EntityInfo,
  nav: Nav,
  other: EntityInfo,
  theirs: NavMap,
  done: (e: EntityInfo, n: string) => boolean,
): Nav | undefined {
  const named = nav.slot ? attr(nav.slot.member, 'InverseProperty')?.args[0] : undefined;
  if (named) return theirs.get(named.split('.').pop() ?? named);
  const pointing = [...theirs.values()].filter(
    (n) => n.target === e && !done(other, n.name) && !(e === other && n.name === nav.name),
  );
  const claimed = pointing.find(
    (n) => n.slot && attr(n.slot.member, 'InverseProperty')?.args[0] === nav.name,
  );
  if (claimed) return claimed;
  const free = pointing.filter((n) => !(n.slot && attr(n.slot.member, 'InverseProperty')));
  return free.length === 1 ? free[0] : undefined;
}

function fluentLink(
  e: EntityInfo,
  other: EntityInfo,
  r: RelationConfig,
  fkOf: (dep: EntityInfo, nav: string, principal: EntityInfo) => string[],
): Link {
  const oneToOne = r.start === 'HasOne' && r.end === 'WithOne';
  const dependentIsE =
    r.start === 'HasOne' ? r.dependent === null || r.dependent === e.name : false;
  const dependent = r.start === 'HasMany' ? other : dependentIsE ? e : other;
  const principal = dependent === e ? other : e;
  const nav = dependent === e ? r.nav : r.inverse;
  const fk = r.foreignKey.length ? r.foreignKey : fkOf(dependent, nav, principal);
  return {
    dependent,
    principal,
    fk,
    principalKey: r.principalKey,
    oneToOne,
    required: r.required,
    onDelete: r.onDelete,
    nav,
  };
}
