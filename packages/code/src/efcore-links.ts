// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { RelationConfig } from './efcore-config';
import { attr } from './efcore-types';
import type { CodeMember, CodeType } from './model';
import type { EntityConfig } from './efcore-config';

export interface Entity {
  readonly type: CodeType;
  readonly table: string;
  readonly config: EntityConfig;
  readonly props: CodeMember[];
  readonly navs: Map<string, { target: string; collection: boolean; member: CodeMember }>;
  keys: string[];
}

export interface Link {
  readonly dependent: Entity;
  readonly principal: Entity;
  readonly fk: string[];
  readonly oneToOne: boolean;
  readonly required: boolean | null;
}

/** FK-egenskaber: angivet, `[ForeignKey]`, eller konventionen NavnId / PrincipalId. */
export function conventionalFk(dep: Entity, nav: string, principal: Entity): string[] {
  const named = dep.props.find((p) => attr(p, 'ForeignKey')?.args[0] === nav);
  const onNav = dep.navs.get(nav)?.member
    ? attr(dep.navs.get(nav)?.member as CodeMember, 'ForeignKey')?.args
    : undefined;
  if (onNav?.length) return [...onNav];
  if (named) return [named.name];
  const pk = principal.keys[0] ?? 'Id';
  const wanted = [
    `${nav}Id`,
    `${principal.type.name}Id`,
    `${nav}${pk}`,
    `${principal.type.name}${pk}`,
  ].map((s) => s.toLowerCase());
  const found = dep.props.find((p) => wanted.includes(p.name.toLowerCase()));
  return found ? [found.name] : [];
}

type Cover = (e: Entity, nav: string) => unknown;

/** Relationer efter konventionerne for navigationer der ikke er konfigureret med fluent API. */
function conventionLinks(
  entities: Map<string, Entity>,
  out: Link[],
  cover: Cover,
  isCovered: (e: Entity, nav: string) => boolean,
  warnings: string[],
): void {
  for (const e of entities.values()) {
    for (const [nav, info] of e.navs) {
      const other = entities.get(info.target);
      if (!other || isCovered(e, nav)) continue;
      if (!info.collection) {
        const inverse = [...other.navs.entries()].find(
          ([n, i]) => i.target === e.type.name && !isCovered(other, n),
        );
        cover(e, nav);
        if (inverse) cover(other, inverse[0]);
        const here = conventionalFk(e, nav, other);
        const there = inverse && here.length === 0 ? conventionalFk(other, inverse[0], e) : [];
        const flip = there.length > 0;
        const fk = flip ? there : here.length ? here : [`${nav}Id`];
        out.push({
          dependent: flip ? other : e,
          principal: flip ? e : other,
          fk,
          oneToOne: Boolean(inverse && !inverse[1].collection),
          required: null,
        });
      } else {
        const back = [...other.navs.entries()].find(
          ([n, i]) => i.target === e.type.name && !isCovered(other, n),
        );
        if (back && back[1].collection) {
          cover(e, nav);
          cover(other, back[0]);
          warnings.push(
            `Many-to-many ${e.type.name}.${nav} <-> ${other.type.name}.${back[0]} was shown with an implicit join table.`,
          );
          out.push(...joinLinks(e, other, entities));
        } else if (!back) {
          cover(e, nav);
          out.push({
            dependent: other,
            principal: e,
            fk: conventionalFk(other, e.type.name, e).length
              ? conventionalFk(other, e.type.name, e)
              : [`${e.type.name}Id`],
            oneToOne: false,
            required: null,
          });
        }
      }
    }
  }
}

export function links(entities: Map<string, Entity>, warnings: string[]): Link[] {
  const out: Link[] = [];
  const covered = new Set<string>();
  const cover = (e: Entity, nav: string) => nav && covered.add(`${e.type.name}.${nav}`);
  const isCovered = (e: Entity, nav: string) => covered.has(`${e.type.name}.${nav}`);
  for (const e of entities.values()) {
    for (const r of e.config.relations) {
      const link = fluentLink(e, r, entities);
      if (!link) {
        warnings.push(
          `Skipped relationship ${e.type.name}.${r.nav}: the related entity is unknown.`,
        );
        continue;
      }
      cover(e, r.nav);
      cover(link.dependent === e ? link.principal : link.dependent, r.inverse);
      out.push(link);
    }
  }
  conventionLinks(entities, out, cover, isCovered, warnings);
  return out;
}

function fluentLink(e: Entity, r: RelationConfig, entities: Map<string, Entity>): Link | null {
  const info = e.navs.get(r.nav);
  const other = info ? entities.get(info.target) : undefined;
  if (!info || !other) return null;
  const oneToOne = r.start === 'HasOne' && r.end === 'WithOne';
  const dependentIsE =
    r.start === 'HasOne' ? r.dependent === null || r.dependent === e.type.name : false;
  const dependent = r.start === 'HasMany' ? other : dependentIsE ? e : other;
  const principal = dependent === e ? other : e;
  const nav = dependent === e ? r.nav : r.inverse;
  const fk = r.foreignKey.length ? r.foreignKey : conventionalFk(dependent, nav, principal);
  return {
    dependent,
    principal,
    fk: fk.length ? fk : [`${nav || principal.type.name}Id`],
    oneToOne,
    required: r.required,
  };
}

function joinLinks(a: Entity, b: Entity, entities: Map<string, Entity>): Link[] {
  const [first, second] = [a, b].sort((x, y) => x.type.name.localeCompare(y.type.name));
  if (!first || !second) return [];
  const name = `${first.type.name}${second.type.name}`;
  const join: Entity = {
    type: { ...first.type, name, members: [] },
    table: name,
    config: { properties: new Map(), relations: [] },
    props: [],
    navs: new Map(),
    keys: [],
  };
  entities.set(`#${name}`, join);
  return [first, second].map((p) => ({
    dependent: join,
    principal: p,
    fk: [`${p.type.name}Id`],
    oneToOne: false,
    required: true,
  }));
}
