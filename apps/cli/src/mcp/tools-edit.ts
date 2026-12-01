// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { z } from 'zod';
import type { DiagramDocument } from '@schemawerk/core';
import {
  addElement,
  addRelation,
  assertRelationsSupported,
  readDocumentFile,
  removeElements,
  resolveEdge,
  resolveNode,
  updateElement,
  updateRelation,
  validateDocument,
  workspaceOf,
  writeDocumentFile,
  type Issue,
} from '../ops';
import { UserError } from '../types';
import { defineTool, pathArg, pointArg, positionArg } from './tool';

interface Edited<R> {
  readonly doc: DiagramDocument;
  readonly result: R;
}

/**
 * Læs, ændr, valider, skriv: alle ændringer sker i hukommelsen først, og filen skrives (atomisk)
 * kun hvis hele ændringen lykkedes, så en fejl midt i et parti efterlader filen urørt.
 */
function mutate<R>(path: string, edit: (doc: DiagramDocument) => Edited<R>) {
  const { doc, result } = edit(readDocumentFile(path));
  writeDocumentFile(path, doc);
  const issues: Issue[] = validateDocument(doc);
  return { ...result, ...(issues.length > 0 ? { issues } : {}) };
}

/** Sætter indeks på fejlen, så AI'en ved hvilket element i partiet der fejlede. */
function nth<T>(index: number, what: string, fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    if (error instanceof UserError)
      throw new UserError(`${what} #${index + 1}: ${error.message} Nothing was changed.`);
    throw error;
  }
}

const element = z.object({
  kind: z
    .string()
    .optional()
    .describe(
      'Element kind from list_diagram_types, e.g. "add-class" or "class"; default: the first kind',
    ),
  text: z
    .string()
    .optional()
    .describe(
      'Content in the diagram type\'s text format. Class: optional «stereotype» line, name, "--", attributes ("+ name: Type"), "--", operations ("+ f(x: int): void"). Entity: name on line 1, then one attribute per line "name: type PK FK UQ NN = default -- comment". Others: the label.',
    ),
  at: pointArg.optional(),
  parent: z
    .string()
    .optional()
    .describe('Parent/anchor element (id or name), e.g. the parent topic in a mind map'),
  color: z.string().optional(),
});

export const addElementsTool = defineTool({
  name: 'add_elements',
  title: 'Add elements',
  description:
    'Add elements (classes, entities, states, topics, …) to a diagram. Returns the new ids in order. Rules of the diagram type apply; nothing is written if one element fails.',
  schema: { path: pathArg, elements: z.array(element).min(1) },
  readOnly: false,
  run: ({ path, elements }) =>
    mutate(path, (start) => {
      let doc = start;
      const ids: string[] = [];
      elements.forEach((input, i) =>
        nth(i, 'Element', () => {
          const ws = workspaceOf(doc);
          const parent = input.parent ? resolveNode(doc, input.parent) : undefined;
          const added = addElement(ws, { ...input, ...(parent ? { parent } : {}) });
          doc = added.doc;
          ids.push(added.id);
        }),
      );
      return { doc, result: { ids } };
    }),
});

const elementPatch = z.object({
  id: z.string().describe('Element id or unique name'),
  text: z.string().optional().describe('New content, in the same text format as add_elements'),
  position: positionArg.optional(),
  color: z.string().nullable().optional().describe('Color id, or null to remove'),
});

export const updateElementsTool = defineTool({
  name: 'update_elements',
  title: 'Update elements',
  description:
    'Change text/content, position or color of existing elements. Replaces the whole text of an element; read_document first to keep what should stay.',
  schema: { path: pathArg, elements: z.array(elementPatch).min(1) },
  readOnly: false,
  run: ({ path, elements }) =>
    mutate(path, (start) => {
      let doc = start;
      elements.forEach((patch, i) =>
        nth(i, 'Element', () => {
          const id = resolveNode(doc, patch.id);
          doc = updateElement(workspaceOf(doc), { ...patch, id });
        }),
      );
      return { doc, result: { updated: elements.length } };
    }),
});

export const removeElementsTool = defineTool({
  name: 'remove_elements',
  title: 'Remove elements',
  description: 'Remove elements; their relations are removed with them (one undo step in the app).',
  schema: {
    path: pathArg,
    ids: z.array(z.string()).min(1).describe('Element ids or unique names'),
  },
  readOnly: false,
  run: ({ path, ids }) =>
    mutate(path, (start) => {
      const resolved = ids.map((id) => resolveNode(start, id));
      const doc = removeElements(workspaceOf(start), resolved);
      return { doc, result: { removed: resolved } };
    }),
});

const relation = z.object({
  source: z
    .string()
    .describe('Source element id or unique name (e.g. the subclass, the child table)'),
  target: z
    .string()
    .describe('Target element id or unique name (e.g. the superclass, the parent table)'),
  kind: z
    .string()
    .optional()
    .describe('Relation kind from list_diagram_types; default: the first kind'),
  label: z.string().optional(),
});

export const addRelationsTool = defineTool({
  name: 'add_relations',
  title: 'Add relations',
  description:
    'Connect elements with relations (inheritance, association, foreign key, message, …). Returns the new relation ids in order, and the kinds actually used (the diagram type may adapt the kind to the element types).',
  schema: { path: pathArg, relations: z.array(relation).min(1) },
  readOnly: false,
  run: ({ path, relations }) =>
    mutate(path, (start) => {
      let doc = start;
      assertRelationsSupported(workspaceOf(doc));
      const ids: string[] = [];
      const kinds: string[] = [];
      relations.forEach((input, i) =>
        nth(i, 'Relation', () => {
          const source = resolveNode(doc, input.source);
          const target = resolveNode(doc, input.target);
          const added = addRelation(workspaceOf(doc), { ...input, source, target });
          doc = added.doc;
          ids.push(added.id);
          kinds.push(added.kind);
        }),
      );
      return { doc, result: { ids, kinds } };
    }),
});

const relationPatch = z.object({
  id: z.string(),
  kind: z.string().optional(),
  label: z.string().optional(),
  sourceLabel: z
    .string()
    .optional()
    .describe('Class diagram: multiplicity at the source end, e.g. "1"'),
  targetLabel: z
    .string()
    .optional()
    .describe('Class diagram: multiplicity at the target end, e.g. "0..*"'),
  sourceCardinality: z
    .string()
    .optional()
    .describe('ER: one, zero-or-one, one-or-more or zero-or-more'),
  targetCardinality: z
    .string()
    .optional()
    .describe('ER: one, zero-or-one, one-or-more or zero-or-more'),
});

export const updateRelationsTool = defineTool({
  name: 'update_relations',
  title: 'Update relations',
  description: 'Change the kind, label, multiplicities or cardinalities of existing relations.',
  schema: { path: pathArg, relations: z.array(relationPatch).min(1) },
  readOnly: false,
  run: ({ path, relations }) =>
    mutate(path, (start) => {
      let doc = start;
      relations.forEach((patch, i) =>
        nth(i, 'Relation', () => {
          doc = updateRelation(workspaceOf(doc), { ...patch, id: resolveEdge(doc, patch.id) });
        }),
      );
      return { doc, result: { updated: relations.length } };
    }),
});

export const removeRelationsTool = defineTool({
  name: 'remove_relations',
  title: 'Remove relations',
  description: 'Remove relations by id. The elements stay.',
  schema: { path: pathArg, ids: z.array(z.string()).min(1) },
  readOnly: false,
  run: ({ path, ids }) =>
    mutate(path, (start) => {
      ids.forEach((id) => resolveEdge(start, id));
      return { doc: removeElements(workspaceOf(start), ids), result: { removed: ids } };
    }),
});

export const editTools = [
  addElementsTool,
  updateElementsTool,
  removeElementsTool,
  addRelationsTool,
  updateRelationsTool,
  removeRelationsTool,
];
