// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/** Navnerum og de typer eller attributter der kræver dem (et mønster pr. navnerum). */
const NEEDS: readonly (readonly [string, RegExp])[] = [
  [
    'System',
    /\b([A-Za-z]+Exception|DateTime|DateTimeOffset|DateOnly|TimeOnly|TimeSpan|Guid|Action|Func|Uri|Math|Convert|Console|Enum|Random|Tuple|Version|Lazy|IDisposable|IComparable|IEquatable|IFormattable|Nullable|Environment)\b/,
  ],
  [
    'System.Collections.Generic',
    /\b(List|Dictionary|IList|IDictionary|HashSet|IEnumerable|ICollection|IReadOnlyList|IReadOnlyCollection|Queue|Stack|KeyValuePair)\s*</,
  ],
  [
    'System.ComponentModel.DataAnnotations',
    /\[(Key|Required|MaxLength|StringLength|Range|EmailAddress|Phone|Url|Timestamp|ConcurrencyCheck)\b/,
  ],
  [
    'System.ComponentModel.DataAnnotations.Schema',
    /\[(Column|Table|ForeignKey|NotMapped|InverseProperty|DatabaseGenerated|Index|Keyless)\b/,
  ],
  ['Microsoft.EntityFrameworkCore', /\b(DbContext|DbSet|DbContextOptions|ModelBuilder)\b/],
];

/**
 * `using`-linjerne for en fil: kun navnerum, som teksten i filen bruger, samt dem `always` kræver
 * (fx navnerummet for en type i et andet navnerum).
 */
export function usingsFor(text: string, always: readonly string[] = []): string[] {
  const names = new Set(always);
  for (const [namespace, pattern] of NEEDS) if (pattern.test(text)) names.add(namespace);
  return [...names].sort().map((n) => `using ${n};`);
}
