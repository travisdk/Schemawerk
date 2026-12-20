// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EdgeLayout } from '@schemawerk/core';
import type { RelationGeometry } from '@schemawerk/uml-common';

/** Geometrien for en pil, som uml-common tegner den (linje, pilespidser og tekster). */
export const relationOf = (edge: EdgeLayout): RelationGeometry =>
  edge.data as unknown as RelationGeometry;
