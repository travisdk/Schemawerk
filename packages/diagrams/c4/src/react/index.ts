// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import {
  BOUNDARY,
  CONTAINER,
  COMPONENT,
  DERIVED_EDGE,
  PERSON,
  RELATIONS,
  SYSTEM,
} from '../constants';
import { DerivedEdge } from './DerivedEdge';
import { LEGEND_NODE } from '../layout';
import { createC4Type } from '../type';
import { BoundaryNode, BoxNode, LegendNode } from './nodes';
import './c4.css';

export { BoundaryNode, BoxNode, LegendNode };

/** C4-modellen klar til editoren. */
export const c4DiagramType: EditorDiagramType = createC4Type(
  {
    [PERSON]: BoxNode,
    [SYSTEM]: BoxNode,
    [CONTAINER]: BoxNode,
    [COMPONENT]: BoxNode,
    [BOUNDARY]: BoundaryNode,
    [LEGEND_NODE]: LegendNode,
  },
  {
    ...Object.fromEntries(Object.keys(RELATIONS).map((kind) => [kind, RelationEdge])),
    [DERIVED_EDGE]: DerivedEdge,
  },
);
