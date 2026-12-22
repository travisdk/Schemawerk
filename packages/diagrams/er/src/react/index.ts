// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import { ENTITY_NODE, IDENTIFYING, NON_IDENTIFYING } from '../constants';
import { createErType } from '../type';
import { EntityNode } from './EntityNode';
import './er.css';

export { EntityNode };

/** ER-diagrammet klar til editoren; relationerne tegnes af den fælles RelationEdge. */
export const erDiagramType: EditorDiagramType = createErType(
  { [ENTITY_NODE]: EntityNode },
  { [IDENTIFYING]: RelationEdge, [NON_IDENTIFYING]: RelationEdge },
);
