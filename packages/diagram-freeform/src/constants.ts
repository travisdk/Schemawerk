// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ShapeId } from '@schemawerk/shapes';

export const FREEFORM_TYPE_ID = 'freeform';

/** Figurer og tekstbokse (`data.shape`), ikoner og billeder er noder; et frit linjeende er et usynligt punkt. */
export const SHAPE_NODE = 'freeform.shape';
export const ICON_NODE = 'freeform.icon';
export const POINT_NODE = 'freeform.point';
export const LINE_EDGE = 'freeform.line';

export const DEFAULT_SHAPE: ShapeId = 'rectangle';
export const DOCUMENT_KEY = '@document';

export const SHAPE_FONT = { size: 14, weight: 400 } as const;
export const ICON_DEFAULT = 48;

export const LINE_KINDS = ['straight', 'orthogonal', 'curved'] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export const END_KINDS = [
  'none',
  'arrow',
  'open-arrow',
  'diamond',
  'open-diamond',
  'circle',
] as const;
export type EndKind = (typeof END_KINDS)[number];

export const DASHES = ['solid', 'dashed', 'dotted'] as const;
export type Dash = (typeof DASHES)[number];

export const ALIGNS = ['left', 'center', 'right'] as const;
export const VALIGNS = ['top', 'middle', 'bottom'] as const;

/** De højst så mange frie farver, diagrammet husker. */
export const RECENT_COLORS = 8;
