// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import {
  ELSE_NODE,
  FRAGMENT_NODE,
  MESSAGES,
  PARTICIPANT_NODE,
  REF_EDGE,
  SEQ_ACTOR_NODE,
} from '../constants';
import { createUmlSequenceType } from '../type';
import { FragmentNode } from './FragmentNode';
import { ParticipantNode } from './ParticipantNode';
import { RefEdge } from './RefEdge';
import './sequence.css';

export { FragmentNode, ParticipantNode, RefEdge };

/** UML-sekvensdiagrammet klar til editoren. */
export const umlSequenceDiagramType: EditorDiagramType = createUmlSequenceType(
  {
    [PARTICIPANT_NODE]: ParticipantNode,
    [SEQ_ACTOR_NODE]: ParticipantNode,
    [FRAGMENT_NODE]: FragmentNode,
    [ELSE_NODE]: FragmentNode,
  },
  {
    ...Object.fromEntries(Object.keys(MESSAGES).map((kind) => [kind, RelationEdge])),
    [REF_EDGE]: RefEdge,
  },
);
