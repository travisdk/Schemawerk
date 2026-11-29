// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@diagrammix/core';
import type { RelationStyle } from '@diagrammix/uml-common';

export const UML_SEQUENCE_TYPE_ID = 'uml-sequence';
export const PARTICIPANT_NODE = 'uml.participant';
export const SEQ_ACTOR_NODE = 'uml.seq-actor';
export const SYNC_MESSAGE = 'uml.sync-message';
export const ASYNC_MESSAGE = 'uml.async-message';
export const REPLY_MESSAGE = 'uml.reply-message';

export interface MessageKind {
  readonly label: string;
  readonly hint: string;
  readonly style: RelationStyle;
  /** PlantUML-pil fra afsender til modtager. */
  readonly plantuml: string;
}

const caption = 'Besked, fx bestil(vare)';

export const MESSAGES: Readonly<Record<string, MessageKind>> = {
  [SYNC_MESSAGE]: {
    label: 'Synkron besked',
    hint: 'kald, venter på svar',
    style: {
      line: 'solid',
      sourceEnd: 'none',
      targetEnd: 'filled-arrow',
      labels: 'name',
      labelCaption: caption,
    },
    plantuml: '->',
  },
  [ASYNC_MESSAGE]: {
    label: 'Asynkron besked',
    hint: 'sendes uden at vente',
    style: {
      line: 'solid',
      sourceEnd: 'none',
      targetEnd: 'arrow',
      labels: 'name',
      labelCaption: caption,
    },
    plantuml: '->>',
  },
  [REPLY_MESSAGE]: {
    label: 'Svar',
    hint: 'returværdi',
    style: {
      line: 'dashed',
      sourceEnd: 'none',
      targetEnd: 'arrow',
      labels: 'name',
      labelCaption: caption,
    },
    plantuml: '-->',
  },
};

/**
 * Reference til et andet forløb (UML "interaction use"): en ramme med
 * mærket «ref» hen over et udsnit af deltagerne. Den er en kant fra den
 * første til den sidste dækkede deltager, så den har sin plads i tiden som
 * en besked (kan flyttes, rammes ind og slettes på samme måde).
 */
export const REF_EDGE = 'uml.ref';

/** Dokumentindstilling (stilnøglen '@document'): aktiveringsbjælker slået fra. */
export const ACTIVATIONS_KEY = 'activations';

export const SEQUENCE_CONNECTION_KINDS: readonly ConnectionKind[] = Object.entries(MESSAGES).map(
  ([id, m]) => ({ id, label: m.label, hint: m.hint }),
);

/** Kombineret fragment (ramme om beskeder); noden er også rammens første gren. */
export const FRAGMENT_NODE = 'uml.fragment';
/** Ekstra gren i et alt-/par-fragment, adskilt af en stiplet linje. */
export const ELSE_NODE = 'uml.else';

export interface FragmentOperator {
  readonly label: string;
  /** Om fragmentet kan have flere grene (else). */
  readonly branches: boolean;
  /** Om man straks skal skrive en betingelse, når rammen oprettes. */
  readonly guard: boolean;
  /** Teksten er et navn (vises uden [ ]), ikke en betingelse. */
  readonly named?: boolean;
}

export const FRAGMENT_OPERATORS: Readonly<Record<string, FragmentOperator>> = {
  alt: { label: 'alt – alternativer', branches: true, guard: true },
  opt: { label: 'opt – valgfrit', branches: false, guard: true },
  loop: { label: 'loop – gentagelse', branches: false, guard: true },
  par: { label: 'par – parallelt', branches: true, guard: false },
  break: { label: 'break – afbryd', branches: false, guard: true },
  critical: { label: 'critical – kritisk region', branches: false, guard: false },
  group: { label: 'group – gruppe med navn', branches: false, guard: true, named: true },
};
