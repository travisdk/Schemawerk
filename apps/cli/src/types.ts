// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import './locale';
import { createRegistry, type DiagramType, type DiagramTypeRegistry } from '@schemawerk/core';
import { createArchitectureType } from '@schemawerk/diagram-architecture';
import { createC4Type } from '@schemawerk/diagram-c4';
import { createDfdType } from '@schemawerk/diagram-dfd';
import { createErType } from '@schemawerk/diagram-er';
import { createFlowchartType } from '@schemawerk/diagram-flowchart';
import { createFreeformType } from '@schemawerk/diagram-freeform';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import { createUmlActivityType } from '@schemawerk/diagram-uml-activity';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createUmlSequenceType } from '@schemawerk/diagram-uml-sequence';
import { createUmlStateType } from '@schemawerk/diagram-uml-state';
import { createUmlUseCaseType } from '@schemawerk/diagram-uml-usecase';

export type LogicType = DiagramType<unknown, unknown>;

/** Diagramtyperne uden React-komponenter: kun logikken (kommandoer, layout, import, eksport). */
export const registry: DiagramTypeRegistry = createRegistry<unknown>([
  createMindMapType({}),
  createUmlClassType({}),
  createUmlUseCaseType({}),
  createUmlStateType({}),
  createUmlActivityType({}),
  createUmlSequenceType({}),
  createErType({}),
  createDfdType({}),
  createArchitectureType({}),
  createC4Type({}),
  createFlowchartType({}),
  createFreeformType({}),
]);

export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

/** Typen med det id; en fejl med listen over gyldige id'er, så den kan rettes. */
export function typeById(id: string): LogicType {
  const type = registry.get(id);
  if (!type) {
    const known = registry.types.map((t) => t.id).join(', ');
    throw new UserError(`Unknown diagram type "${id}". Valid types: ${known}.`);
  }
  return type;
}
