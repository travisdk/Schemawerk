// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import { CLASS_NODE, NOTE_NODE, RELATIONS } from '../constants';
import { createUmlClassType } from '../type';
import { ClassNode } from './ClassNode';
import { NoteNode } from './NoteNode';
import './class.css';

export { ClassNode, NoteNode };

/** UML-klassediagrammet klar til editoren. */
export const umlClassDiagramType: EditorDiagramType = createUmlClassType(
  { [CLASS_NODE]: ClassNode, [NOTE_NODE]: NoteNode },
  Object.fromEntries(Object.keys(RELATIONS).map((kind) => [kind, RelationEdge])),
);
