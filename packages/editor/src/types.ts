// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ComponentType } from 'react';
import type {
  DiagramDocument,
  DiagramNode,
  DiagramType,
  DiagramTypeRegistry,
  EdgeLayout,
  NodeLayout,
  Rect,
} from '@schemawerk/core';

/** Det en diagramtypes nodekomponent får fra editoren. */
export interface DiagramNodeProps {
  readonly node: DiagramNode;
  /** Typenavne i diagrammet; sat mens noden redigeres (se DiagramType.typeNamesOf). */
  readonly knownTypes?: readonly string[];
  readonly layout: NodeLayout;
  readonly selected: boolean;
  /** Sat mens noden redigeres; initialText erstatter teksten (fx når man begynder at skrive). */
  readonly editing: { readonly initialText?: string; readonly focus?: string } | null;
  /** Noden er mål for en igangværende træk-og-slip. */
  readonly dropTarget: boolean;
  onCommitText(text: string): void;
  onCancelEdit(): void;
  /** Tab trykket under redigering: gem teksten og lad diagramtypen håndtere Tab. */
  onTabFromEdit(text: string): void;
  /** Ny størrelse efter træk i en kant (diagramkoordinater); se DiagramType.resizeNode. */
  onResize(bounds: Rect): void;
  /** Kører en af typens handlinger på dette element (fx at folde en gren ud fra en mærkat). */
  onAction(actionId: string): void;
}

export interface DiagramEdgeProps {
  readonly edge: EdgeLayout;
  readonly doc: DiagramDocument;
  readonly selected: boolean;
  /** Sat mens kantens tekster redigeres. */
  readonly editing: { readonly initialText?: string; readonly focus?: string } | null;
  onCommitText(text: string): void;
  onCancelEdit(): void;
  /** Markér kanten og start redigering af dens tekster. */
  onEdit(): void;
  /** Slet kanten (via diagramtypens Delete-tast, så typens egne regler gælder). */
  /** Navnet er trukket hen ad linjen: andelen af dens længde. */
  onMoveLabel(fraction: number): void;
  onDelete(): void;
}

export type EditorDiagramType = DiagramType<
  ComponentType<DiagramNodeProps>,
  ComponentType<DiagramEdgeProps>
> & {
  /** Et panel ved siden af lærredet (fx figurpaletten og udseendet i et frit diagram). */
  readonly panel?: ComponentType;
};

export type EditorRegistry = DiagramTypeRegistry<
  ComponentType<DiagramNodeProps>,
  ComponentType<DiagramEdgeProps>
>;
