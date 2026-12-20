// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Ikonsæt og deres licenser. Kun tilladende licenser må komme ind; GPL og lignende afvises, når et
 * sæt registreres. Nye kilder (fx Tabler eller Material Symbols) tilføjes som endnu et `IconSet`.
 */

export const ALLOWED_LICENSES = ['MIT', 'Apache-2.0', 'ISC', 'CC0-1.0', 'CC-BY-4.0'] as const;

export type IconLicense = (typeof ALLOWED_LICENSES)[number];

export interface IconSet {
  /** Præfikset i ikonets id, fx `lucide` i `lucide:database`. */
  readonly id: string;
  readonly name: string;
  readonly license: IconLicense;
  readonly homepage: string;
}

export const LUCIDE_SET: IconSet = {
  id: 'lucide',
  name: 'Lucide',
  license: 'ISC',
  homepage: 'https://lucide.dev',
};

/** Tabler, kun outline-varianten (ikke de udfyldte). Geometrien kommer fra `@tabler/icons` (MIT). */
export const TABLER_SET: IconSet = {
  id: 'tabler',
  name: 'Tabler',
  license: 'MIT',
  homepage: 'https://tabler.io/icons',
};

/** Lucide først: ved et navn i begge sæt vises Lucide-udgaven. */
export const ICON_SETS: readonly IconSet[] = [LUCIDE_SET, TABLER_SET];

/** Id på et ikonsæt, som det står før kolonet i et ikon-id. */
export type IconSetId = 'lucide' | 'tabler';

/** Sættets visningsnavn, fx «Tabler» (ukendte id'er giver id'et selv). */
export function setName(id: string): string {
  return ICON_SETS.find((set) => set.id === id)?.name ?? id;
}

/** Sættet kontrolleres, så en kilde med forkert licens ikke kan komme ind ved en fejl. */
export function assertAllowed(set: { readonly id: string; readonly license: string }): void {
  if (!(ALLOWED_LICENSES as readonly string[]).includes(set.license))
    throw new Error(`Icon set "${set.id}" has a license that is not allowed: ${set.license}`);
}

for (const set of ICON_SETS) assertAllowed(set);

/** Ikonets id: `<sæt>:<navn>`. */
export const iconId = (set: IconSet, name: string): string => `${set.id}:${name}`;

/** Et ikon-id delt i sæt og navn; null hvis strengen ikke ligner et id. */
export function parseIconId(ref: unknown): { set: string; name: string } | null {
  if (typeof ref !== 'string') return null;
  const match = /^([a-z0-9-]{1,32}):([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(ref);
  return match ? { set: match[1] as string, name: match[2] as string } : null;
}

/** Et neutralt tegn (stiplet firkant) i et 24×24-felt, når ikonet ikke findes. */
export const PLACEHOLDER_MARKUP =
  '<rect x="3" y="3" width="18" height="18" rx="3" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="1"/>';
