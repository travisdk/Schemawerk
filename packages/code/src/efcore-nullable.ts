// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeType } from './model';
import { parseTypeExpr } from './type-text';

const VALUE_TYPES = new Set(
  'int long short byte sbyte uint ulong ushort bool decimal double float char DateTime DateTimeOffset DateOnly TimeOnly TimeSpan Guid'.split(
    ' ',
  ),
);

/**
 * Er nullable reference types slået til? Projektfilen læses ikke, så det afgøres af koden: en reference-
 * type med `?` (`string?`, `Location?`) eller en `null!`-initialisering viser, at forfatteren bruger dem.
 * Uden spor behandles strenge og klasser som valgfri, ligesom EF Core gør i et projekt uden nullable.
 */
export function usesNullableReferences(types: readonly CodeType[]): boolean {
  const structs = new Set(
    types.filter((t) => t.kind === 'struct' || t.kind === 'enum').map((t) => t.name),
  );
  const annotated = (text: string) => {
    const expr = parseTypeExpr(text);
    return (
      expr.nullable && expr.name !== '' && !VALUE_TYPES.has(expr.name) && !structs.has(expr.name)
    );
  };
  return types.some(
    (t) =>
      t.nullableEnabled ||
      t.members.some(
        (m) =>
          annotated(m.type) ||
          m.params.some((p) => annotated(p.type)) ||
          /(^|[=\s])(null|default)!/.test(m.initializer ?? ''),
      ),
  );
}
