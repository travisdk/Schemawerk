// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';

/** Hvad der blev højreklikket på, og hvor. */
export interface ContextTarget {
  readonly kind: 'node' | 'edge' | 'pane' | 'drop';
  readonly id: string | null;
  readonly clientX: number;
  readonly clientY: number;
  /** Punktet i diagramkoordinater. */
  readonly point: Point;
}

export interface CanvasProps {
  onContextMenu?(target: ContextTarget): void;
}

export interface CanvasHandle {
  /** Et elements midte i klientkoordinater (fx til at åbne en menu med tastaturet). */
  clientPointOf(id: string): { x: number; y: number } | null;
  /** Lærredets midte i klientkoordinater og diagramkoordinater. */
  center(): { client: { x: number; y: number }; point: Point } | null;
  /**
   * Diagrampunktet under et skærmpunkt; null uden for lærredet. Regnet ud fra det udsnit, der vises nu:
   * storens udsnit følger først med lidt efter en bevægelse.
   */
  pointAt(client: Point): Point | null;
  fit(animate?: boolean): void;
  zoomIn(): void;
  zoomOut(): void;
  focus(): void;
}
