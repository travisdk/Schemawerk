// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@diagrammix/editor';
import { RelationEdge } from '@diagrammix/uml-common/react';
import { CHOICE_NODE, FINAL_NODE, INITIAL_NODE, STATE_NODE, TRANSITION } from '../constants';
import { createUmlStateType } from '../type';
import { PseudoStateNode, StateNode } from './nodes';
import './state.css';

export { PseudoStateNode, StateNode };

/** UML-tilstandsdiagrammet klar til editoren. */
export const umlStateDiagramType: EditorDiagramType = createUmlStateType(
  {
    [STATE_NODE]: StateNode,
    [INITIAL_NODE]: PseudoStateNode,
    [FINAL_NODE]: PseudoStateNode,
    [CHOICE_NODE]: PseudoStateNode,
  },
  { [TRANSITION]: RelationEdge },
);
