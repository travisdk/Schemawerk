// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeType } from './model';
import type { ProjectNullable } from './msbuild';
import { parseTypeExpr } from './type-text';

const VALUE_TYPES = new Set(
  'int long short byte sbyte uint ulong ushort bool decimal double float char DateTime DateTimeOffset DateOnly TimeOnly TimeSpan Guid'.split(
    ' ',
  ),
);

/**
 * Reserven når ingen projektfil findes: nullable reference types gættes ud fra koden: en reference-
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
      t.nullableContext === 'enable' ||
      t.members.some(
        (m) =>
          annotated(m.type) ||
          m.params.some((p) => annotated(p.type)) ||
          /(^|[=\s])(null|default)!/.test(m.initializer ?? ''),
      ),
  );
}

/** Afgør pr. type, om nullable reference types er slået til. */
export interface NullableResolver {
  of(type: CodeType): boolean;
  /** Er svaret for mindst én type gættet ud fra koden, fordi ingen projektfil blev fundet? */
  guessed(): boolean;
}

/**
 * Som MSBuild og compileren: `#nullable`-direktivet ved typen vinder, ellers projektets `Nullable`
 * (`.csproj`, Directory.Build.props …); først uden projektfil gættes der ud fra koden.
 */
export function nullableResolver(
  types: readonly CodeType[],
  project: ProjectNullable | null,
): NullableResolver {
  let used = false;
  let guess: boolean | undefined;
  return {
    of(type) {
      if (type.nullableContext === 'enable') return true;
      if (type.nullableContext === 'disable') return false;
      const fromProject = project?.of(type.file) ?? null;
      if (fromProject !== null) return fromProject;
      used = true;
      return (guess ??= usesNullableReferences(types));
    },
    guessed: () => used,
  };
}
