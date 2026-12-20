// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ShapeId } from '@schemawerk/shapes';

export const FLOWCHART_TYPE_ID = 'flowchart';

/** Alle figurer er noder af samme type; figuren står i `data.shape`, start/slut i `data.role`. */
export const SHAPE_NODE = 'flowchart.shape';
export const LANE_NODE = 'flowchart.lane';
export const FLOW_EDGE = 'flowchart.flow';

export const DEFAULT_SHAPE: ShapeId = 'process';

export const SHAPE_FONT = { size: 14, weight: 400 } as const;

export const LANE_STYLE = {
  font: { size: 14, weight: 700 },
  title: 32,
  padding: 32,
  emptyWidth: 220,
  emptyHeight: 320,
} as const;

/** Dokumentets indstillinger (fx retning) ligger i stilene under denne nøgle. */
export const DOCUMENT_KEY = '@document';
