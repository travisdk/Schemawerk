// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PropertyConfig } from './efcore-config';
import { slotsOf, type Env } from './efcore-env';
import { attr, columnType } from './efcore-types';
import type { CodeMember } from './model';
import { elementOf, parseTypeExpr, unwrapNullable } from './type-text';

export const num = (v: string | undefined) =>
  v !== undefined && /^\d+$/.test(v) ? Number(v) : null;

const ENUM_TYPES: Record<string, string> = { byte: 'tinyint', short: 'smallint', long: 'bigint' };

/** Kolonnetypen for en C#-type efter værdikonvertering, enum og eksplicit type. */
export function typeOfProperty(
  type: string,
  cfg: PropertyConfig,
  member: CodeMember | null,
  env: Env,
  depth = 0,
): string {
  const column = member ? attr(member, 'Column') : undefined;
  const explicit = cfg.columnType ?? column?.args.find((a) => a.startsWith('TypeName='))?.slice(9);
  if (explicit) return explicit;
  const maxLength =
    cfg.maxLength ??
    num(member ? attr(member, 'MaxLength')?.args[0] : undefined) ??
    num(member ? attr(member, 'StringLength')?.args[0] : undefined);
  const expr = parseTypeExpr(type);
  const conv = cfg.conversion;
  let result: string;
  if (conv?.provider) result = columnType(conv.provider, maxLength, env.enums);
  else if (conv?.member && depth < 3)
    result = viaMember(expr.name, conv.member, maxLength, env, depth);
  else if (env.enums.has(expr.name)) result = ENUM_TYPES[env.enums.get(expr.name) ?? ''] ?? 'int';
  else result = plainType(type, maxLength, env);
  const precision =
    cfg.precision ?? attr(member ?? { attributes: [] }, 'Precision')?.args.join(',');
  return precision && result === 'decimal' ? `decimal(${precision})` : result;
}

/** Uden konvertering: et stærkt typet id gemmes som det omslutter, og en samling af dem som tekst (JSON). */
function plainType(type: string, maxLength: number | null, env: Env): string {
  const expr = unwrapNullable(parseTypeExpr(type));
  const element = elementOf(expr);
  if (element) return env.ids.has(element.name) ? 'text' : columnType(type, maxLength, env.enums);
  const id = env.ids.get(expr.name);
  return columnType(id?.underlying ?? type, maxLength, env.enums);
}

/** `HasConversion(id => id.Value, …)`: kolonnen får typen af medlemmet på værditypen. */
function viaMember(
  typeName: string,
  member: string,
  maxLength: number | null,
  env: Env,
  depth: number,
): string {
  const owner = env.byName.get(typeName);
  const slot = owner ? slotsOf(owner, env, new Set()).get(member) : undefined;
  return slot
    ? typeOfProperty(slot.type, maxLength ? { maxLength } : {}, slot.member, env, depth + 1)
    : columnType(typeName, maxLength, env.enums);
}
