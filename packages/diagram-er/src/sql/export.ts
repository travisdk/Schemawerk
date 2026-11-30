// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import type { Attribute } from '../entity';
import { documentToModel, type ErModel, type ModelEntity } from '../model';
import { quoteName, sqlType, type SqlDialect } from './dialect';

/**
 * SQL DDL: CREATE TABLE pr. entitet med kolonner, typer, NOT NULL,
 * DEFAULT, UNIQUE og PRIMARY KEY. Fremmednøgler (kun relationer med koblede
 * fremmednøgler) skrives i SQLite inde i CREATE TABLE og ellers som ALTER
 * TABLE … ADD CONSTRAINT bagefter, så tabellernes rækkefølge er ligegyldig.
 */

interface ForeignKey {
  readonly holder: string;
  readonly other: string;
  readonly columns: readonly string[];
  readonly references: readonly string[];
}

function foreignKeys(model: ErModel): ForeignKey[] {
  return model.relations.flatMap((r) => {
    const fk = r.foreignKey;
    if (!fk) return [];
    const holder = fk.side === 'source' ? r.source : r.target;
    const other = fk.side === 'source' ? r.target : r.source;
    return [{ holder, other, columns: fk.columns, references: fk.references }];
  });
}

const constraintName = (prefix: string, ...parts: string[]) =>
  `${prefix}_${parts.join('_')}`.replace(/[^A-Za-z0-9_]+/g, '_').toLowerCase();

function columnLine(a: Attribute, dialect: SqlDialect): string {
  const parts = [quoteName(a.name, dialect), sqlType(a.type, dialect)];
  if (!a.nullable || a.pk) parts.push('NOT NULL');
  if (a.default !== null) parts.push(`DEFAULT ${a.default}`);
  if (a.unique && !a.pk) parts.push('UNIQUE');
  return `  ${parts.join(' ')}`;
}

function foreignKeyClause(fk: ForeignKey, dialect: SqlDialect): string {
  const q = (names: readonly string[]) => names.map((n) => quoteName(n, dialect)).join(', ');
  return `FOREIGN KEY (${q(fk.columns)}) REFERENCES ${quoteName(fk.other, dialect)} (${q(fk.references)})`;
}

function createTable(entity: ModelEntity, inline: readonly ForeignKey[], dialect: SqlDialect) {
  const lines = entity.attributes.map((a) => columnLine(a, dialect));
  const keys = entity.attributes.filter((a) => a.pk).map((a) => quoteName(a.name, dialect));
  if (keys.length > 0)
    lines.push(
      `  CONSTRAINT ${constraintName('pk', entity.name)} PRIMARY KEY (${keys.join(', ')})`,
    );
  for (const fk of inline)
    lines.push(
      `  CONSTRAINT ${constraintName('fk', fk.holder, ...fk.columns)} ${foreignKeyClause(fk, dialect)}`,
    );
  // En tabel uden kolonner er ikke gyldig SQL; den får en kommentar i stedet.
  const body = lines.length > 0 ? lines.join(',\n') : '  -- (no columns)';
  return `CREATE TABLE ${quoteName(entity.name, dialect)} (\n${body}\n);`;
}

export function toSql(doc: DiagramDocument, dialect: SqlDialect): string {
  const model = documentToModel(doc);
  // I tabellernes rækkefølge (som importen læser dem), så en rundtur giver samme tekst.
  const order = new Map(model.entities.map((e, i) => [e.name, i]));
  const fks = foreignKeys(model).sort(
    (a, b) => (order.get(a.holder) ?? 0) - (order.get(b.holder) ?? 0),
  );
  const inline = dialect === 'sqlite';
  const parts = model.entities.map((entity) =>
    createTable(entity, inline ? fks.filter((fk) => fk.holder === entity.name) : [], dialect),
  );
  if (!inline)
    for (const fk of fks)
      parts.push(
        `ALTER TABLE ${quoteName(fk.holder, dialect)} ADD CONSTRAINT ${constraintName('fk', fk.holder, ...fk.columns)} ${foreignKeyClause(fk, dialect)};`,
      );
  return `${parts.join('\n\n')}\n`;
}
