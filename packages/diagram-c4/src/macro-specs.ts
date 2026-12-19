// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Makronavnene i C4-PlantUML og Mermaid C4, og hvad de betyder i modellen.
import type { BoundaryKind, Shape } from './constants';
import type { ElementKind } from './text-model';

export interface ElementSpec {
  readonly kind: ElementKind;
  readonly external: boolean;
  readonly shape: Shape;
  /** Formen kan ikke gemmes for denne type (fx en database-system). */
  readonly droppedShape?: string;
}

export const ELEMENTS: Readonly<Record<string, ElementSpec>> = {
  Person: { kind: 'person', external: false, shape: 'box' },
  Person_Ext: { kind: 'person', external: true, shape: 'box' },
  System: { kind: 'system', external: false, shape: 'box' },
  System_Ext: { kind: 'system', external: true, shape: 'box' },
  SystemDb: { kind: 'system', external: false, shape: 'box', droppedShape: 'database' },
  SystemDb_Ext: { kind: 'system', external: true, shape: 'box', droppedShape: 'database' },
  SystemQueue: { kind: 'system', external: false, shape: 'box', droppedShape: 'queue' },
  SystemQueue_Ext: { kind: 'system', external: true, shape: 'box', droppedShape: 'queue' },
  Container: { kind: 'container', external: false, shape: 'box' },
  Container_Ext: { kind: 'container', external: true, shape: 'box' },
  ContainerDb: { kind: 'container', external: false, shape: 'database' },
  ContainerDb_Ext: { kind: 'container', external: true, shape: 'database' },
  ContainerQueue: { kind: 'container', external: false, shape: 'queue' },
  ContainerQueue_Ext: { kind: 'container', external: true, shape: 'queue' },
  Component: { kind: 'component', external: false, shape: 'box' },
  Component_Ext: { kind: 'component', external: true, shape: 'box' },
  ComponentDb: { kind: 'component', external: false, shape: 'box', droppedShape: 'database' },
  ComponentDb_Ext: { kind: 'component', external: true, shape: 'box', droppedShape: 'database' },
  ComponentQueue: { kind: 'component', external: false, shape: 'box', droppedShape: 'queue' },
  ComponentQueue_Ext: { kind: 'component', external: true, shape: 'box', droppedShape: 'queue' },
};

export const BOUNDARIES: Readonly<Record<string, BoundaryKind>> = {
  Enterprise_Boundary: 'enterprise',
  System_Boundary: 'system',
  Container_Boundary: 'container',
};

export const RELATIONS: Readonly<Record<string, boolean>> = {
  Rel: false,
  BiRel: true,
  Rel_U: false,
  Rel_D: false,
  Rel_L: false,
  Rel_R: false,
  Rel_Back: false,
  Rel_Neighbor: false,
};
