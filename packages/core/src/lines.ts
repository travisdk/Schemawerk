// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Standardvalget for linjer: et diagram uden eget valg får rette vinkler op til så mange
 * elementer og lige linjer derover, fordi rette vinkler bliver dyre at beregne
 * (docs/layout-2026-12.md). Grænsen rører aldrig et valg, brugeren selv har truffet.
 */
export const AUTO_ORTHOGONAL_LIMIT = 150;
