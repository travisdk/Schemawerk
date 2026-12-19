// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EdgeLayout, FontSpec, NodeLayout } from '@schemawerk/core';
import type { Side } from './constants';
import type { NodeImage } from './image';
import type { DecorItem } from './decor';

/** Typerne for layoutets præsentationsdata (nodernes og kanternes), brugt af layoutet, tegningen og Reacts komponenter. */

export type NodeVariant = 'root' | 'branch' | 'leaf';

/** Præsentationsdata som layoutet giver nodekomponenten og SVG-eksporten. */
export interface MindMapNodeData {
  readonly variant: NodeVariant;
  readonly depth: number;
  readonly side: Side | null;
  /** Palet-id for grenens farve; null for roden. */
  readonly color: string | null;
  readonly lines: readonly string[];
  readonly empty: boolean;
  readonly font: FontSpec;
  readonly paddingX: number;
  readonly paddingY: number;
  readonly lineHeight: number;
  readonly hasChildren: boolean;
  readonly collapsed: boolean;
  /** Alle skjulte efterkommere, og kun de direkte underemner (tallet «+N» på mærkaten). */
  readonly hiddenCount: number;
  readonly hiddenDirect: number;
  /** Bredden der er reserveret til fold-indikatoren (0 hvis ikke foldet). */
  readonly badgeWidth: number;
  /** Billedet over teksten, hvis noden har et. */
  readonly image: NodeImage | null;
  /** Noten (detaljetekst) på emnet, eller null; vises som et mærke og ikke i layoutet. */
  readonly note: string | null;
  /** Ikoner og markører foran teksten, i den rækkefølge de vises. */
  readonly decor: readonly DecorItem[];
  /** Bredden af den tekstlinje der står først (til centrering af ikoner og tekst). */
  readonly firstLineWidth: number;
}

export interface MindMapEdgeData {
  readonly color: string | null;
  readonly depth: number;
  readonly side: Side;
  /** Organisationsdiagram: linjen går lodret fra forælderens underkant til barnets overkant. */
  readonly vertical?: boolean;
}

export function mindMapNodeData(layout: NodeLayout): MindMapNodeData {
  return layout.data as unknown as MindMapNodeData;
}

export function mindMapEdgeData(layout: EdgeLayout): MindMapEdgeData {
  return layout.data as unknown as MindMapEdgeData;
}
