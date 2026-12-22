// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ModelRelation } from '@schemawerk/diagram-er';
import { classify } from './efcore-columns';
import { rootOf } from './efcore-entities';
import type { EntityInfo, Slot } from './efcore-env';
import type { Link } from './efcore-links';
import type { Layout, Shared } from './efcore-tables';
import { elementOf, parseTypeExpr, unwrapNullable } from './type-text';

/** Relationer fra egenskaber af en anden entitets id-type, når hverken navigation eller fluent API har dem. */

interface IdProperty {
  readonly owner: EntityInfo;
  readonly slot: Slot;
  readonly target: EntityInfo;
  readonly collection: boolean;
}

function idProperties(shared: Shared): IdProperty[] {
  const names = new Set(shared.entities.keys());
  return [...shared.entities.values()].flatMap((owner) =>
    classify(owner.slots, owner.config, names, shared.embedded).scalars.flatMap((slot) => {
      const expr = unwrapNullable(parseTypeExpr(slot.type));
      const element = elementOf(expr);
      const id = shared.env.ids.get((element ?? expr).name);
      const target = id && shared.entities.get(id.entity.name);
      if (!target) return [];
      // Entitetens egen nøgle er ingen reference.
      const own = ['Id', `${owner.name}Id`, `${target.name}Id`].includes(slot.name);
      if (own && rootOf(owner) === rootOf(target)) return [];
      return [{ owner, slot, target, collection: element !== null }];
    }),
  );
}

export function idLinks(shared: Shared, known: readonly Link[]): Link[] {
  return idProperties(shared)
    .filter(
      ({ owner, slot, collection }) =>
        !collection && !known.some((l) => l.dependent === owner && l.fk.includes(slot.name)),
    )
    .map(({ owner, slot, target }) => ({
      dependent: owner,
      principal: target,
      fk: [slot.name],
      principalKey: [],
      oneToOne: false,
      required: null,
      onDelete: null,
      nav: '',
    }));
}

/** En samling af id'er ligger i én kolonne; relationen er mange-til-mange uden fremmednøgle. */
export function idCollections(shared: Shared, layout: Layout): ModelRelation[] {
  return idProperties(shared).flatMap(({ owner, slot, target, collection }) => {
    const [source, other] = [layout.tableOf.get(owner), layout.tableOf.get(target)];
    if (!collection || !source || !other) return [];
    return [
      {
        source,
        target: other,
        sourceCardinality: 'zero-or-more' as const,
        targetCardinality: 'zero-or-more' as const,
        identifying: false,
        label: slot.name,
        foreignKey: null,
      },
    ];
  });
}
