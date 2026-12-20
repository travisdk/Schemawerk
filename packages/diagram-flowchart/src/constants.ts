// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { FontSpec } from '@schemawerk/core';
import type { ShapeId } from '@schemawerk/shapes';

export const FLOWCHART_TYPE_ID = 'flowchart';
/** En figur. Figurtypen ligger i `data.shape`, og start/slut i `data.role` (terminatoren). */
export const SHAPE_NODE = 'flowchart.shape';
/** En pil. Teksten på pilen ligger i `data.label`. */
export const FLOW_EDGE = 'flowchart.flow';

export const DEFAULT_SHAPE: ShapeId = 'process';

/** Skrifttypen i figurerne (samme som aktivitetsdiagrammets handlinger). */
export const SHAPE_FONT: FontSpec = { size: 14, weight: 400 };
