// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** En del af figuren. `fill` tegnes med fyldfarven, og alle dele tegnes med stregen. */
export interface ShapePart {
  readonly d: string;
  readonly fill: boolean;
}
