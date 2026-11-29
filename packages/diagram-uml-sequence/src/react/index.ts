// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@diagrammix/editor';
import { RelationEdge } from '@diagrammix/uml-common/react';
import { ELSE_NODE, FRAGMENT_NODE, MESSAGES, PARTICIPANT_NODE, SEQ_ACTOR_NODE } from '../constants';
import { createUmlSequenceType } from '../type';
import { FragmentNode } from './FragmentNode';
import { ParticipantNode } from './ParticipantNode';
import './sequence.css';

export { FragmentNode, ParticipantNode };

/** UML-sekvensdiagrammet klar til editoren. */
export const umlSequenceDiagramType: EditorDiagramType = createUmlSequenceType(
  {
    [PARTICIPANT_NODE]: ParticipantNode,
    [SEQ_ACTOR_NODE]: ParticipantNode,
    [FRAGMENT_NODE]: FragmentNode,
    [ELSE_NODE]: FragmentNode,
  },
  Object.fromEntries(Object.keys(MESSAGES).map((kind) => [kind, RelationEdge])),
);
