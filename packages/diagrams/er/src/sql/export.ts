// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import type { Attribute } from '../entity';
import type { EntityIndex } from '../indexes';
import { documentToModel, type ErModel, type ModelEntity } from '../model';
import { quoteName, sqlType, type SqlDialect } from './dialect';

/**
 * SQL DDL: CREATE TABLE pr. entitet med kolonner, typer, NOT NULL,
 * DEFAULT, UNIQUE og PRIMARY KEY. Fremmednøgler (kun relationer med koblede
 * fremmednøgler) skrives i SQLite inde i CREATE TABLE og ellers som ALTER
 * TABLE … ADD CONSTRAINT bagefter, så tabellernes rækkefølge er ligegyldig. Sletteadfærden skrives som
 * ON DELETE (`Cascade`, `SetNull`, `SetDefault`, `Restrict` og `NoAction`; EF Cores `Client…` findes ikke i
 * databasen), og indekser som CREATE [UNIQUE] INDEX … [WHERE filter] til sidst.
 */

interface ForeignKey {
  readonly holder: string;
  readonly other: string;
  readonly columns: readonly string[];
  readonly references: readonly string[];
  readonly onDelete: string | undefined;
}

function foreignKeys(model: ErModel): ForeignKey[] {
  return model.relations.flatMap((r) => {
    const fk = r.foreignKey;
    if (!fk) return [];
    const holder = fk.side === 'source' ? r.source : r.target;
    const other = fk.side === 'source' ? r.target : r.source;
    return [
      { holder, other, columns: fk.columns, references: fk.references, onDelete: r.onDelete },
    ];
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

/** `ON DELETE …` for en sletteadfærd; tom for det databasen selv gør (NO ACTION) eller ikke kender. */
function onDeleteClause(behavior: string | undefined, dialect: SqlDialect): string {
  switch (behavior) {
    case 'Cascade':
      return ' ON DELETE CASCADE';
    case 'SetNull':
      return ' ON DELETE SET NULL';
    case 'SetDefault':
      return ' ON DELETE SET DEFAULT';
    case 'Restrict':
      // SQL Server har ikke RESTRICT; NO ACTION virker på samme måde.
      return dialect === 'sqlserver' ? ' ON DELETE NO ACTION' : ' ON DELETE RESTRICT';
    case 'NoAction':
      return ' ON DELETE NO ACTION';
    default:
      return '';
  }
}

function foreignKeyClause(fk: ForeignKey, dialect: SqlDialect): string {
  const q = (names: readonly string[]) => names.map((n) => quoteName(n, dialect)).join(', ');
  return `FOREIGN KEY (${q(fk.columns)}) REFERENCES ${quoteName(fk.other, dialect)} (${q(fk.references)})${onDeleteClause(fk.onDelete, dialect)}`;
}

function indexStatement(table: string, i: EntityIndex, dialect: SqlDialect): string {
  const name = i.name ?? constraintName(i.unique ? 'ux' : 'ix', table, ...i.columns);
  const cols = i.columns.map((c) => quoteName(c, dialect)).join(', ');
  const filter = i.filter ? ` WHERE ${i.filter}` : '';
  return `CREATE ${i.unique ? 'UNIQUE ' : ''}INDEX ${quoteName(name, dialect)} ON ${quoteName(table, dialect)} (${cols})${filter};`;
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
  for (const entity of model.entities)
    for (const i of entity.indexes ?? []) parts.push(indexStatement(entity.name, i, dialect));
  return `${parts.join('\n\n')}\n`;
}
