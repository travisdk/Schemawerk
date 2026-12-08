// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  emptyAttribute,
  type Attribute,
  type EntityIndex,
  type ModelRelation,
} from '@schemawerk/diagram-er';
import { isDbContext } from './efcore-types';
import type { Env } from './efcore-env';
import type { CodeType } from './model';
import { parseTypeExpr } from './type-text';

/**
 * ASP.NET Core Identity: `IdentityDbContext<TUser, TRole, TKey>` lægger de samme syv tabeller ind i modellen,
 * men de står ikke i projektets egne filer. Her er de, så en ApplicationUser får sine AspNetUsers-kolonner.
 */
export interface IdentityInfo {
  readonly user: string | null;
  readonly role: string | null;
  readonly key: string;
}

const KEY_TYPES: Record<string, string> = {
  string: 'text',
  Guid: 'uuid',
  int: 'int',
  long: 'bigint',
};

/** Identitetskonteksten i typerne, hvis der er en: de brugerdefinerede typer og nøgletypen. */
export function identityOf(types: readonly CodeType[], env: Env): IdentityInfo | null {
  for (const ctx of types.filter((t) => isDbContext(t, env.byName)))
    for (const b of ctx.bases) {
      const expr = parseTypeExpr(b);
      if (!/^Identity\w*DbContext$/.test(expr.name)) continue;
      const own = (i: number) => {
        const n = expr.args[i]?.name;
        return n && env.byName.get(n) ? n : null;
      };
      const key = expr.args[2]?.name ?? 'string';
      return { user: own(0), role: own(1), key: KEY_TYPES[key] ?? 'text' };
    }
  return null;
}

const col = (name: string, type: string, nullable = false, pk = false): Attribute => ({
  ...emptyAttribute(name, type),
  pk,
  nullable: !pk && nullable,
});

export const userColumns = (key: string): Attribute[] => [
  col('Id', key, false, true),
  col('UserName', 'varchar(256)', true),
  { ...col('NormalizedUserName', 'varchar(256)', true), unique: true },
  col('Email', 'varchar(256)', true),
  col('NormalizedEmail', 'varchar(256)', true),
  col('EmailConfirmed', 'boolean'),
  col('PasswordHash', 'text', true),
  col('SecurityStamp', 'text', true),
  col('ConcurrencyStamp', 'text', true),
  col('PhoneNumber', 'text', true),
  col('PhoneNumberConfirmed', 'boolean'),
  col('TwoFactorEnabled', 'boolean'),
  col('LockoutEnd', 'datetime', true),
  col('LockoutEnabled', 'boolean'),
  col('AccessFailedCount', 'int'),
];

export const roleColumns = (key: string): Attribute[] => [
  col('Id', key, false, true),
  col('Name', 'varchar(256)', true),
  { ...col('NormalizedName', 'varchar(256)', true), unique: true },
  col('ConcurrencyStamp', 'text', true),
];

const rel = (
  source: string,
  target: string,
  column: string,
  identifying = false,
): ModelRelation => ({
  source,
  target,
  sourceCardinality: 'zero-or-more',
  targetCardinality: 'one',
  identifying,
  label: '',
  onDelete: 'Cascade',
  foreignKey: { side: 'source', columns: [column], references: ['Id'] },
});

/** De tabeller der altid er med: koblinger, krav, logins og tokens. */
export function identityJoinTables(key: string) {
  const claim = (fk: string): Attribute[] => [
    { ...col('Id', 'int', false, true) },
    col(fk, key),
    col('ClaimType', 'text', true),
    col('ClaimValue', 'text', true),
  ];
  const tables = [
    {
      name: 'AspNetUserRoles',
      columns: [col('UserId', key, false, true), col('RoleId', key, false, true)],
    },
    { name: 'AspNetUserClaims', columns: claim('UserId') },
    {
      name: 'AspNetUserLogins',
      columns: [
        col('LoginProvider', 'text', false, true),
        col('ProviderKey', 'text', false, true),
        col('ProviderDisplayName', 'text', true),
        col('UserId', key),
      ],
    },
    {
      name: 'AspNetUserTokens',
      columns: [
        col('UserId', key, false, true),
        col('LoginProvider', 'text', false, true),
        col('Name', 'text', false, true),
        col('Value', 'text', true),
      ],
    },
    { name: 'AspNetRoleClaims', columns: claim('RoleId') },
  ];
  const relations = [
    rel('AspNetUserRoles', 'AspNetUsers', 'UserId', true),
    rel('AspNetUserRoles', 'AspNetRoles', 'RoleId', true),
    rel('AspNetUserClaims', 'AspNetUsers', 'UserId'),
    rel('AspNetUserLogins', 'AspNetUsers', 'UserId'),
    rel('AspNetUserTokens', 'AspNetUsers', 'UserId', true),
    rel('AspNetRoleClaims', 'AspNetRoles', 'RoleId'),
  ];
  return { tables, relations };
}

/** Identitetens egne indekser: `EmailIndex` er ikke unik; de unikke (`UserNameIndex`, `RoleNameIndex`) er UQ på kolonnen. */
export const identityIndexes = (table: string): EntityIndex[] =>
  table === 'AspNetUsers'
    ? [{ name: 'EmailIndex', columns: ['NormalizedEmail'], unique: false, filter: null }]
    : [];
