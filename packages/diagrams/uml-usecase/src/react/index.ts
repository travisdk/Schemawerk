// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import { ACTOR_NODE, SYSTEM_NODE, USECASE_NODE, USECASE_RELATIONS } from '../constants';
import { createUmlUseCaseType } from '../type';
import { ActorNode, SystemNode, UseCaseNode } from './nodes';
import './usecase.css';

export { ActorNode, SystemNode, UseCaseNode };

/** UML-use case-diagrammet klar til editoren. */
export const umlUseCaseDiagramType: EditorDiagramType = createUmlUseCaseType(
  { [ACTOR_NODE]: ActorNode, [USECASE_NODE]: UseCaseNode, [SYSTEM_NODE]: SystemNode },
  Object.fromEntries(Object.keys(USECASE_RELATIONS).map((kind) => [kind, RelationEdge])),
);
