// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from './messages';
/** JSON-kompatible værdier, så dokumenter altid kan serialiseres tabsfrit. */
export type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

export type JsonObject = { readonly [key: string]: JsonValue };

export interface DiagramNode {
  readonly id: string;
  /** Diagramtype-specifik nodetype, fx "mindmap.topic". */
  readonly type: string;
  readonly text: string;
  readonly data: JsonObject;
}

export interface DiagramEdge {
  readonly id: string;
  readonly type: string;
  readonly source: string;
  readonly target: string;
  readonly data: JsonObject;
}

/** Visuelle overstyringer pr. element (node eller kant), nøglet på element-id. */
export type ElementStyle = JsonObject & { readonly color?: string };

export interface DocumentMetadata {
  readonly title: string;
  readonly createdAt: string;
  readonly modifiedAt: string;
}

export interface DiagramDocument {
  readonly id: string;
  readonly diagramType: string;
  readonly schemaVersion: number;
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
  readonly styles: { readonly [elementId: string]: ElementStyle };
  readonly metadata: DocumentMetadata;
}

/** Nuværende version af filformatet. Hæves ved inkompatible ændringer, med en migrering. */
export const CURRENT_SCHEMA_VERSION = 2;

export function findNode(doc: DiagramDocument, id: string): DiagramNode | undefined {
  return doc.nodes.find((n) => n.id === id);
}

export function getNode(doc: DiagramDocument, id: string): DiagramNode {
  const node = findNode(doc, id);
  if (!node) throw new Error(t('error.unknownNode', { id }));
  return node;
}

export function findEdge(doc: DiagramDocument, id: string): DiagramEdge | undefined {
  return doc.edges.find((e) => e.id === id);
}

export interface NewDocumentInit {
  readonly id: string;
  readonly diagramType: string;
  readonly title: string;
  readonly nodes?: readonly DiagramNode[];
  readonly edges?: readonly DiagramEdge[];
  readonly now?: string;
}

export function createDocument(init: NewDocumentInit): DiagramDocument {
  const now = init.now ?? new Date().toISOString();
  return {
    id: init.id,
    diagramType: init.diagramType,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    nodes: init.nodes ?? [],
    edges: init.edges ?? [],
    styles: {},
    metadata: { title: init.title, createdAt: now, modifiedAt: now },
  };
}
