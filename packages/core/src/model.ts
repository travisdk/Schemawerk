// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DocumentAssets } from './images';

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
  /**
   * Kildekodens placering set fra .swerk-filen (kun relative stier, se source-location.ts). Den
   * fulde sti gemmes aldrig i filen, men i appens lokale indstillinger.
   */
  readonly codeSource?: readonly string[];
}

export interface DiagramDocument {
  readonly id: string;
  readonly diagramType: string;
  readonly schemaVersion: number;
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
  readonly styles: { readonly [elementId: string]: ElementStyle };
  readonly metadata: DocumentMetadata;
  /** Billeder der bruges af elementerne (id → billede); se images.ts. */
  readonly assets?: DocumentAssets;
  /**
   * Elementer, der er skjult i visningen, fx fælles basisklasser (version 5). De er gemt med deres
   * forbindelser, så de kan vises igen uden tab; de tegnes, layoutes og redigeres ikke.
   */
  readonly hidden?: HiddenElements;
}

export interface HiddenElements {
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
}

/** Nuværende version af filformatet. Hæves ved inkompatible ændringer, med en migrering. */
export const CURRENT_SCHEMA_VERSION = 5;

export function findNode(doc: DiagramDocument, id: string): DiagramNode | undefined {
  return doc.nodes.find((n) => n.id === id);
}

/** Synlige og skjulte elementer samlet, fx til eksport, der altid skal have alt med. */
export function allElements(doc: DiagramDocument): {
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
} {
  return {
    nodes: [...doc.nodes, ...(doc.hidden?.nodes ?? [])],
    edges: [...doc.edges, ...(doc.hidden?.edges ?? [])],
  };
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
