// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  splitIndexes,
  type EntityIndex,
  type ErModel,
  type ModelRelation,
} from '@schemawerk/diagram-er';
import type { EntityConfig } from './efcore-config';

/** Indekserne fra `HasIndex`, `HasAlternateKey` og `[Index]`, med egenskaberne oversat til kolonner. */
export function indexesOf(config: EntityConfig, column: (prop: string) => string): EntityIndex[] {
  return config.indexes.map((i) => ({
    name: i.name,
    columns: i.props.map(column),
    unique: i.unique,
    filter: i.filter,
  }));
}

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i]?.toLowerCase());

/** Tilføjer indekser til en liste; et indeks med samme kolonner, unikhed og filter findes kun én gang. */
export function addIndexes(into: EntityIndex[], more: readonly EntityIndex[]): void {
  for (const i of more)
    if (
      !into.some(
        (x) => same(x.columns, i.columns) && x.unique === i.unique && x.filter === i.filter,
      )
    )
      into.push(i);
}

/** Kolonnerne i relationens fremmednøgle og tabellen de står i. */
function foreignKeyOf(r: ModelRelation) {
  const fk = r.foreignKey;
  return fk ? { table: fk.side === 'source' ? r.source : r.target, columns: fk.columns } : null;
}

/**
 * Samler indekserne i modellen: EF Core lægger selv et ikke-unikt indeks på hver fremmednøgle
 * (`IX_Tabel_Kolonne`). Det står i ModelSnapshot, men ikke i koden, og er støj i diagrammet; derfor udelades
 * det i begge kilder, så de giver det samme. Indekser du selv har valgt (andre kolonner, unikke, filtre)
 * bliver, og et unikt indeks på én kolonne uden filter bliver kolonnens UQ.
 */
export function finishIndexes(model: ErModel): ErModel {
  const keys = model.relations.flatMap((r) => foreignKeyOf(r) ?? []);
  const automatic = (table: string, i: EntityIndex) =>
    !i.unique &&
    !i.filter &&
    keys.some((k) => k.table.toLowerCase() === table.toLowerCase() && same(k.columns, i.columns));
  return {
    ...model,
    entities: model.entities.map((e) => {
      const { indexes: all = [], ...rest } = e;
      const split = splitIndexes(
        e.attributes,
        all.filter((i) => !automatic(e.name, i)),
      );
      return {
        ...rest,
        attributes: split.attributes,
        ...(split.indexes.length > 0 ? { indexes: split.indexes } : {}),
      };
    }),
  };
}
