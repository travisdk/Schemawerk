// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge } from '@schemawerk/core';
import { ASYNC_MESSAGE, SYNC_MESSAGE } from './constants';

/**
 * Husker activate-linjer under import (PlantUML og Mermaid). Står der ingen,
 * udledes aktiveringerne som normalt. Står der nogen, aktiverer en besked kun
 * sin modtager, hvis den straks efterfølges af `activate <modtager>` (eller
 * Mermaids `->>+`).
 */
export class ManualActivations {
  private any = false;
  private readonly activated = new Set<DiagramEdge>();

  /** Teksten bruger activate/deactivate. */
  seen(): void {
    this.any = true;
  }

  /** `activate who` lige efter beskeden `after`. */
  activate(after: DiagramEdge | undefined, who: string): void {
    this.any = true;
    if (after && after.target === who) this.activated.add(after);
  }

  /** Beskederne med `data.activate` sat, hvor det afviger fra standarden. */
  apply(edges: readonly DiagramEdge[]): DiagramEdge[] {
    if (!this.any) return [...edges];
    return edges.map((e) => {
      if (e.type !== SYNC_MESSAGE && e.type !== ASYNC_MESSAGE) return e;
      const wanted = this.activated.has(e);
      const standard = e.type === SYNC_MESSAGE;
      return wanted === standard ? e : { ...e, data: { ...e.data, activate: wanted } };
    });
  }
}
