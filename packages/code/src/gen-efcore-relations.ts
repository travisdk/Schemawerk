// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ErModel, ModelRelation } from '@schemawerk/diagram-er';
import { plural, propName } from './gen-names';

/** Hvordan en ER-relation udtrykkes i C#: navigationer, fremmednøgle og om den skal sættes op med fluent API. */
export interface RelPlan {
  readonly relation: ModelRelation;
  /** Klassen der har fremmednøglen, og klassen den peger på. */
  readonly dep: string;
  readonly principal: string;
  readonly depTable: string;
  readonly principalTable: string;
  /** Navigationen på den afhængige klasse, og på forælderen (samling, eller én ved 1:1). */
  readonly depNav: string;
  readonly prinNav: string;
  readonly fk: string[];
  readonly keys: string[];
  readonly oneToOne: boolean;
  readonly optional: boolean;
  /** To relationer mellem de samme klasser, eller en selv-relation: navigationerne parres med `[InverseProperty]`. */
  readonly inverse: boolean;
  readonly fluent: boolean;
  /** Fremmednøglen peger ikke på forælderens primærnøgle. */
  readonly explicitKey: boolean;
}

const stripId = (column: string) => propName(column).replace(/_?Id$/i, '');

/** Et navn der ikke allerede er brugt i klassen; ellers prøves tilføjelser og til sidst et løbenummer. */
function unique(used: Set<string>, ...candidates: string[]): string {
  const base = candidates.find((c) => c && !used.has(c)) ?? `${candidates[0] || 'Item'}`;
  let name = base;
  for (let n = 2; used.has(name); n++) name = `${base}${n}`;
  used.add(name);
  return name;
}

/** Planlægger relationerne; `classOf` giver klassenavnet for hver tabel. */
export function planRelations(model: ErModel, classOf: ReadonlyMap<string, string>): RelPlan[] {
  const used = new Map<string, Set<string>>();
  for (const e of model.entities)
    used.set(
      classOf.get(e.name) ?? '',
      new Set([...e.attributes.map((a) => propName(a.name)), classOf.get(e.name) ?? '']),
    );
  const pairs = new Map<string, number>();
  const sides = model.relations.flatMap((r) => (r.foreignKey ? [{ r, fk: r.foreignKey }] : []));
  for (const { r } of sides) {
    const key = [r.source, r.target].sort().join('|');
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  const plans: RelPlan[] = [];
  for (const { r, fk } of sides) {
    const depTable = fk.side === 'source' ? r.source : r.target;
    const principalTable = fk.side === 'source' ? r.target : r.source;
    const dep = classOf.get(depTable);
    const principal = classOf.get(principalTable);
    if (!dep || !principal) continue;
    const depCard = fk.side === 'source' ? r.sourceCardinality : r.targetCardinality;
    const prinCard = fk.side === 'source' ? r.targetCardinality : r.sourceCardinality;
    const entity = model.entities.find((e) => e.name === depTable);
    const optional = (entity?.attributes ?? []).some(
      (a) => fk.columns.includes(a.name) && a.nullable,
    );
    const oneToOne = depCard === 'zero-or-one';
    const depNav = unique(
      used.get(dep) ?? new Set(),
      fk.columns.length === 1 ? stripId(fk.columns[0] ?? '') : '',
      principal,
    );
    const prinNav = unique(
      used.get(principal) ?? new Set(),
      oneToOne ? dep : plural(propName(depTable)),
      `${oneToOne ? dep : plural(propName(depTable))}${depNav}`,
    );
    const principalEntity = model.entities.find((e) => e.name === principalTable);
    const pk = (principalEntity?.attributes ?? []).filter((a) => a.pk).map((a) => a.name);
    const toProps = (cols: readonly string[]) => cols.map((c) => propName(c));
    const standardKey =
      fk.references.length === pk.length && fk.references.every((c, i) => c === pk[i]);
    const crowded =
      (pairs.get([r.source, r.target].sort().join('|')) ?? 0) > 1 || depTable === principalTable;
    plans.push({
      relation: r,
      dep,
      principal,
      depTable,
      principalTable,
      depNav,
      prinNav,
      fk: toProps(fk.columns),
      keys: toProps(fk.references),
      oneToOne,
      optional: optional || prinCard !== 'one',
      inverse: crowded,
      fluent: r.onDelete !== undefined || fk.columns.length > 1 || oneToOne || !standardKey,
      explicitKey: !standardKey,
    });
  }
  return plans;
}
