// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  errorsOf,
  validateStructure,
  type DiagramDocument,
  type JsonObject,
  type JsonValue,
  type ValidationIssue,
} from '@schemawerk/core';
import { creationActions } from './elements';
import { typeById } from '../types';

/** Placeringsfelter hører til layoutet og vises som `position`, ikke som egenskaber. */
const LAYOUT_KEYS = new Set(['x', 'y']);

function properties(data: JsonObject): JsonObject | undefined {
  const entries = Object.entries(data).filter(([key]) => !LAYOUT_KEYS.has(key));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

const position = (data: JsonObject) =>
  typeof data.x === 'number' && typeof data.y === 'number'
    ? { x: Math.round(data.x), y: Math.round(data.y) }
    : undefined;

export interface DocumentDescription {
  readonly title: string;
  readonly diagramType: string;
  readonly counts: { readonly elements: number; readonly relations: number };
  readonly elements: readonly JsonValue[];
  readonly relations: readonly JsonValue[];
}

const clean = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Struktureret, kompakt beskrivelse med stabile id'er (de samme som i .swerk-filen). */
export function describeDocument(doc: DiagramDocument): DocumentDescription {
  const elements = doc.nodes.map((n) =>
    clean({
      id: n.id,
      type: n.type,
      text: n.text,
      position: position(n.data),
      properties: properties(n.data),
      color: doc.styles[n.id]?.color,
    }),
  );
  const relations = doc.edges.map((e) =>
    clean({
      id: e.id,
      type: e.type,
      source: e.source,
      target: e.target,
      properties: properties(e.data),
    }),
  );
  return {
    title: doc.metadata.title,
    diagramType: doc.diagramType,
    counts: { elements: elements.length, relations: relations.length },
    elements: elements as JsonValue[],
    relations: relations as JsonValue[],
  };
}

export interface Issue {
  readonly severity: 'error' | 'warning';
  readonly path: string;
  readonly message: string;
}

/** Strukturkontrol plus diagramtypens egne regler. */
export function validateDocument(doc: DiagramDocument): Issue[] {
  const issues: ValidationIssue[] = [
    ...validateStructure(doc),
    ...typeById(doc.diagramType).validate(doc),
  ];
  const errors = new Set(errorsOf(issues));
  return issues.map((i) => ({
    severity: errors.has(i) ? 'error' : 'warning',
    path: i.path,
    message: i.message,
  }));
}

export interface TypeInfo {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly elementKinds: readonly string[];
  readonly relationKinds: readonly string[];
  readonly colors: readonly string[];
  readonly textExports: readonly string[];
  readonly textImports: readonly string[];
}

export function describeType(id: string): TypeInfo {
  const type = typeById(id);
  return {
    id: type.id,
    name: type.displayName,
    description: type.description ?? '',
    elementKinds: creationActions(type).map((a) => a.id),
    relationKinds: (type.connectionKinds ?? []).map((k) => k.id),
    colors: (type.colorChoices ?? []).map((c) => c.id),
    textExports: (type.textExports ?? []).map((e) => e.id),
    textImports: (type.textImports ?? []).map((i) => i.id),
  };
}
