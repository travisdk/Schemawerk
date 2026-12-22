// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import { COMPONENT_NODE, JUNCTION_NODE, PERSON_NODE, RELATIONS, ZONE_NODE } from '../constants';
import { createArchitectureType } from '../type';
import { ComponentNode, ZoneNode } from './nodes';
import './architecture.css';

export { ComponentNode, ZoneNode };

/** Arkitekturoversigten klar til editoren. */
export const architectureDiagramType: EditorDiagramType = createArchitectureType(
  {
    [COMPONENT_NODE]: ComponentNode,
    [PERSON_NODE]: ComponentNode,
    [JUNCTION_NODE]: ComponentNode,
    [ZONE_NODE]: ZoneNode,
  },
  Object.fromEntries(Object.keys(RELATIONS).map((kind) => [kind, RelationEdge])),
);
