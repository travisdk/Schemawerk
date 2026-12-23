// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Valgfrie evner en diagramtype kan have; se `DiagramType`. */
import type { DiagramDocument } from './model';
import type { EditorContext, EditorEffect } from './diagram-type';

/** Et trin på stien ned gennem underdiagrammerne; `id` null er det øverste niveau. */
export interface LevelStep {
  readonly id: string | null;
  readonly label: string;
}

export interface IconSlot {
  /** Elementets ikon-id, fx `lucide:database`; null uden ikon. */
  current(doc: DiagramDocument, nodeId: string): string | null;
  /** Sætter (eller med null fjerner) ikonet. */
  set(ctx: EditorContext, nodeId: string, ref: string | null): EditorEffect | null;
}

/** Diagrammer i flere niveauer: ét dokument, hvor et element kan åbnes som underdiagram. */
export interface DiagramLevels {
  /** Niveauet som et dokument for sig, med de afledte relationer (markeret i kantens data). */
  levelDocument?(doc: DiagramDocument, scope: string | null): DiagramDocument;
  /** Niveauet et element står på; undefined når det ikke findes i dokumentet. */
  scopeOf(doc: DiagramDocument, elementId: string): string | null | undefined;
  /** Stien fra det øverste niveau til `scope`. */
  path(doc: DiagramDocument, scope: string | null): readonly LevelStep[];
  /** Alle niveauer i læserækkefølge: det øverste først, derefter hvert underdiagram (1, 1.1, 1.2, 2 …). */
  scopes(doc: DiagramDocument): readonly (string | null)[];
  /**
   * En entydig nøgle pr. niveau, som kommandolinjen og MCP-serveren bruger til at vælge et niveau (fx «1.2» eller
   * «online-shop/api»). Det øverste niveau hedder `top`, og nøglerne må ikke gentage sig.
   */
  keys(doc: DiagramDocument): ReadonlyMap<string | null, string>;
  /** Om et dobbeltklik på elementet åbner dets underdiagram (ellers redigeres teksten). */
  opensOnDoubleClick?(doc: DiagramDocument, elementId: string): boolean;
}

/** En besked til brugeren som del af en handling (fx hvorfor intet blev slettet). */
export interface EffectNotice {
  readonly notice?: string;
  /**
   * Ændringer i træk med samme nøgle (fx indtastning i ét felt i sidepanelet) fortrydes som ét trin.
   */
  readonly merge?: string;
}

export type { WithSidePanel } from './panel';
