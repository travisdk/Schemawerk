import type { EditorDiagramType } from '@diagrammix/editor';
import { RelationEdge } from '@diagrammix/uml-common/react';
import { MESSAGES, PARTICIPANT_NODE, SEQ_ACTOR_NODE } from '../constants';
import { createUmlSequenceType } from '../type';
import { ParticipantNode } from './ParticipantNode';
import './sequence.css';

export { ParticipantNode };

/** UML-sekvensdiagrammet klar til editoren. */
export const umlSequenceDiagramType: EditorDiagramType = createUmlSequenceType(
  { [PARTICIPANT_NODE]: ParticipantNode, [SEQ_ACTOR_NODE]: ParticipantNode },
  Object.fromEntries(Object.keys(MESSAGES).map((kind) => [kind, RelationEdge])),
);
