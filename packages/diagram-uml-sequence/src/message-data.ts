// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Det en beskeds data siger om dens tekst. */

export const labelOf = (data: Record<string, unknown>) =>
  typeof data.label === 'string' ? data.label : '';

/** Hvor mellem afsender og modtager teksten står: brugerens valg, ellers midt på. */
export function labelShare(data: Record<string, unknown>): number {
  const at = data.labelAt;
  return typeof at === 'number' && Number.isFinite(at) ? Math.min(1, Math.max(0, at)) : 0.5;
}
